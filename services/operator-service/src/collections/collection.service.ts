import crypto from "crypto";
import { AppError, logger } from "@app/shared";
import { EventFactory, ROUTING_KEYS, SERVICES } from "@lupetopay/event-bus";
import { config, eventBus, type Environment } from "../config/config";
import { prisma } from "../lib/prisma.client";
import { OperatorService } from "../operators/operator.service";
import { getCollectionProvider } from "../providers/registry";
import { ProviderError, type CollectionStatusResult } from "../providers/provider.types";
import type { Prisma } from "../generated/prisma/client";
import type { collection_status } from "../generated/prisma/enums";
import type { CollectionUpdatedPayload, InitiateCollectionDTO } from "./collection.types";

type CollectionWithOperator = Prisma.OperatorCollectionGetPayload<{ include: { operator: true } }>;

/** Délai au-delà duquel une référence inconnue de l'opérateur signifie que la requête n'a jamais abouti. */
const NOT_FOUND_GRACE_MS = 2 * 60_000;

export class CollectionService {

    // =====================================================
    // INITIATION
    // =====================================================

    static async initiate(dto: InitiateCollectionDTO) {
        CollectionService.validate(dto);

        // Idempotence : une seule collecte par paiement, même en cas de rejeu.
        const existing = await prisma.operatorCollection.findUnique({
            where: { payment_id: dto.payment_id },
            include: { operator: true },
        });
        if (existing) return CollectionService.toView(existing);

        const { operator, msisdn } = await OperatorService.resolve({
            msisdn: dto.msisdn,
            operator_code: dto.operator_code,
            environment: dto.environment,
        });
        const provider = getCollectionProvider(operator.code);

        const forcedCurrency = provider.forcedCurrency(dto.environment);
        if (!forcedCurrency && dto.currency !== operator.currency) {
            throw new AppError(
                `${operator.name} n'accepte que la devise ${operator.currency}`,
                422, "CURRENCY_NOT_SUPPORTED",
            );
        }

        let collection = await prisma.operatorCollection.create({
            data: {
                id: crypto.randomUUID(),
                payment_id: dto.payment_id,
                operator_id: operator.id,
                environment: dto.environment,
                amount: dto.amount,
                currency: dto.currency,
                operator_currency: forcedCurrency ?? dto.currency,
                payer_msisdn: msisdn,
            },
            include: { operator: true },
        });

        try {
            const result = await provider.requestCollection(dto.environment, {
                reference: collection.id,
                amount: collection.amount,
                currency: collection.operator_currency,
                msisdn,
                external_id: dto.payment_id,
                payer_message: dto.payer_message,
                payee_note: dto.payee_note,
                payer: dto.payer,
                callback_url: CollectionService.callbackUrl(operator.code),
            });

            if (result.executor === "DIRECT") {
                await CollectionService.logEvent(collection.id, "REQUEST_SENT", result.http_status, null);
            } else {
                // Exécution déléguée (YabetooPay) : on mémorise l'exécuteur et sa référence pour relire le statut au même endroit.
                collection = await prisma.operatorCollection.update({
                    where: { id: collection.id },
                    data: { executor: result.executor, executor_reference: result.reference ?? null },
                    include: { operator: true },
                });
                await CollectionService.logEvent(collection.id, "REQUEST_SENT", result.http_status, {
                    executor: result.executor, executor_reference: result.reference ?? null,
                });
                if (result.settled) CollectionService.watchSettlement(collection.id, result.settled);
            }
        } catch (error) {
            if (!(error instanceof ProviderError)) throw error;

            await CollectionService.logEvent(collection.id, "REQUEST_FAILED", error.http_status, {
                message: error.message, code: error.code, raw: error.raw ?? null,
            });

            if (error.outcome_unknown) {
                // Timeout / 5xx : MoMo a peut-être accepté la demande. La collecte reste
                // PENDING et la réconciliation tranchera en interrogeant le statut.
                logger.warn("Issue inconnue de la requête opérateur, vérification différée", {
                    collection_id: collection.id, error: error.message,
                });
            } else {
                const failed = await CollectionService.finalize(collection, "FAILED", {
                    provider_status: error.code ?? `HTTP_${error.http_status}`,
                    failure_reason: error.message,
                });
                return CollectionService.toView(failed ?? collection);
            }
        }

        return CollectionService.toView(collection);
    }

    private static validate(dto: InitiateCollectionDTO) {
        if (!dto.payment_id) throw new AppError("payment_id requis", 400);
        if (!dto.environment || !["SANDBOX", "PRODUCTION"].includes(dto.environment)) {
            throw new AppError("environment invalide (SANDBOX | PRODUCTION)", 400);
        }
        if (!/^[1-9]\d{0,11}$/.test(String(dto.amount ?? ""))) {
            throw new AppError("Le montant doit être un entier strictement positif", 400, "INVALID_AMOUNT");
        }
        if (!/^[A-Z]{3}$/.test(dto.currency ?? "")) throw new AppError("Devise invalide", 400, "INVALID_CURRENCY");
        if (!dto.msisdn) throw new AppError("Numéro du payeur requis", 400, "INVALID_MSISDN");
    }

    private static callbackUrl(operatorCode: string): string | undefined {
        if (!config.momo_callback_base_url) return undefined;
        return `${config.momo_callback_base_url}/callbacks/${operatorCode.toLowerCase()}/collections`;
    }

    // =====================================================
    // LECTURE / RAFRAICHISSEMENT DU STATUT
    // =====================================================

    static async getByPaymentId(paymentId: string, refresh = false) {
        const collection = await prisma.operatorCollection.findUnique({
            where: { payment_id: paymentId },
            include: { operator: true },
        });
        if (!collection) throw new AppError("Collecte introuvable", 404, "COLLECTION_NOT_FOUND");

        if (refresh && collection.status === "PENDING") {
            return CollectionService.toView(await CollectionService.refreshStatus(collection));
        }
        return CollectionService.toView(collection);
    }

    /**
     * Interroge l'opérateur et applique le statut obtenu.
     * Seule source de vérité pour un passage à un statut final.
     */
    static async refreshStatus(collection: CollectionWithOperator): Promise<CollectionWithOperator> {
        if (collection.status !== "PENDING") return collection;

        const provider = getCollectionProvider(collection.operator.code);
        let result: CollectionStatusResult;

        try {
            result = await provider.getCollectionStatus(collection.environment as Environment, collection.id, {
                executor: collection.executor === "YABETOO" ? "YABETOO" : "DIRECT",
                reference: collection.executor_reference,
            });
        } catch (error) {
            if (!(error instanceof ProviderError)) throw error;

            await CollectionService.logEvent(collection.id, "STATUS_CHECKED", error.http_status, {
                message: error.message, code: error.code,
            });

            const neverReachedOperator = error.http_status === 404
                && Date.now() - collection.created_at.getTime() > NOT_FOUND_GRACE_MS;

            if (neverReachedOperator) {
                return (await CollectionService.finalize(collection, "FAILED", {
                    provider_status: "NOT_FOUND",
                    failure_reason: "Demande inconnue de l'opérateur",
                })) ?? collection;
            }

            return prisma.operatorCollection.update({
                where: { id: collection.id },
                data: { last_checked_at: new Date() },
                include: { operator: true },
            });
        }

        await CollectionService.logEvent(collection.id, "STATUS_CHECKED", 200, result.raw);

        if (result.status === "PENDING") {
            return prisma.operatorCollection.update({
                where: { id: collection.id },
                data: { provider_status: result.raw_status, last_checked_at: new Date() },
                include: { operator: true },
            });
        }

        return (await CollectionService.finalize(collection, result.status, {
            provider_status: result.raw_status,
            provider_transaction_id: result.provider_transaction_id ?? null,
            failure_reason: result.failure_reason ?? null,
        })) ?? collection;
    }

    /**
     * Passage à un statut final, une seule fois : la mise à jour est conditionnée
     * à status = PENDING, donc callback et polling simultanés ne publient pas deux fois.
     * Retourne null si un autre traitement a déjà finalisé la collecte.
     */
    private static async finalize(
        collection: CollectionWithOperator,
        status: Exclude<collection_status, "PENDING">,
        details: { provider_status: string | null; provider_transaction_id?: string | null; failure_reason?: string | null },
    ): Promise<CollectionWithOperator | null> {
        const now = new Date();
        const { count } = await prisma.operatorCollection.updateMany({
            where: { id: collection.id, status: "PENDING" },
            data: {
                status,
                provider_status: details.provider_status,
                provider_transaction_id: details.provider_transaction_id ?? null,
                failure_reason: status === "SUCCESSFUL" ? null : details.failure_reason ?? null,
                completed_at: now,
                last_checked_at: now,
            },
        });
        if (count === 0) return null;

        const updated = await prisma.operatorCollection.findUniqueOrThrow({
            where: { id: collection.id },
            include: { operator: true },
        });
        await CollectionService.publishUpdate(updated);
        return updated;
    }

    // =====================================================
    // CALLBACK OPERATEUR
    // =====================================================

    /**
     * Le callback n'est jamais cru sur parole (il n'est pas signé) : il sert
     * uniquement de déclencheur pour relire le statut auprès de l'opérateur.
     */
    static async handleCallback(operatorCode: string, body: Record<string, unknown>) {
        const paymentId = typeof body?.externalId === "string" ? body.externalId : null;
        if (!paymentId) return;

        const collection = await prisma.operatorCollection.findUnique({
            where: { payment_id: paymentId },
            include: { operator: true },
        });
        if (!collection || collection.operator.code !== operatorCode) return;

        await CollectionService.logEvent(collection.id, "CALLBACK_RECEIVED", null, body);
        await CollectionService.refreshStatus(collection);
    }

    /**
     * Webhook YabetooPay : sert uniquement de déclencheur (la signature est vérifiée par la route),
     * le statut est relu auprès de YabetooPay.
     */
    static async handleExecutorNotification(executorReference: string) {
        const collection = await prisma.operatorCollection.findFirst({
            where: { executor: "YABETOO", executor_reference: executorReference },
            include: { operator: true },
        });
        if (!collection) return;

        await CollectionService.logEvent(collection.id, "CALLBACK_RECEIVED", null, { executor: "YABETOO", executor_reference: executorReference });
        await CollectionService.refreshStatus(collection);
    }

    /**
     * Suit l'appel long d'un exécuteur (confirmation YabetooPay, ouverte jusqu'à la validation du payeur).
     * Terminé : le statut est relu. Refus définitif : la collecte échoue tout de suite.
     * Issue inconnue : la réconciliation prend le relais.
     */
    private static watchSettlement(collectionId: string, settled: Promise<void>) {
        const load = () => prisma.operatorCollection.findUnique({ where: { id: collectionId }, include: { operator: true } });

        settled
            .then(async () => {
                const current = await load();
                if (current) await CollectionService.refreshStatus(current);
            })
            .catch(async (error) => {
                const current = await load();
                if (!current) return;
                if (error instanceof ProviderError && !error.outcome_unknown) {
                    await CollectionService.logEvent(collectionId, "REQUEST_FAILED", error.http_status, {
                        message: error.message, code: error.code, raw: error.raw ?? null,
                    });
                    await CollectionService.finalize(current, "FAILED", {
                        provider_status: error.code ?? `HTTP_${error.http_status}`,
                        failure_reason: error.message,
                    });
                    return;
                }
                logger.error(`Suivi de l'exécution de la collecte ${collectionId} impossible`, error);
            })
            .catch((error) => logger.error(`Suivi de l'exécution de la collecte ${collectionId} en échec`, error));
    }

    // =====================================================
    // RECONCILIATION
    // =====================================================

    /** Collectes en attente à revérifier (les plus anciennes d'abord). */
    static async reconcilePending(batchSize = 50) {
        const now = Date.now();
        const pending = await prisma.operatorCollection.findMany({
            where: {
                status: "PENDING",
                created_at: { lt: new Date(now - 10_000) },
                OR: [
                    { last_checked_at: null },
                    { last_checked_at: { lt: new Date(now - config.reconciliation_interval_ms) } },
                ],
            },
            include: { operator: true },
            orderBy: { created_at: "asc" },
            take: batchSize,
        });

        const maxPendingMs = config.collection_max_pending_minutes * 60_000;

        for (const collection of pending) {
            try {
                const refreshed = await CollectionService.refreshStatus(collection);
                if (refreshed.status === "PENDING" && now - refreshed.created_at.getTime() > maxPendingMs) {
                    await CollectionService.logEvent(collection.id, "EXPIRED", null, null);
                    await CollectionService.finalize(refreshed, "EXPIRED", {
                        provider_status: refreshed.provider_status,
                        failure_reason: `Aucune réponse finale de l'opérateur après ${config.collection_max_pending_minutes} minutes`,
                    });
                }
            } catch (error) {
                logger.error(`Réconciliation impossible pour la collecte ${collection.id}`, error);
            }
        }

        return pending.length;
    }

    // =====================================================
    // UTILITAIRES
    // =====================================================

    private static async publishUpdate(collection: CollectionWithOperator) {
        const payload: CollectionUpdatedPayload = {
            payment_id: collection.payment_id,
            collection_id: collection.id,
            operator_code: collection.operator.code,
            status: collection.status,
            provider_status: collection.provider_status,
            provider_transaction_id: collection.provider_transaction_id,
            failure_reason: collection.failure_reason,
            completed_at: collection.completed_at?.toISOString() ?? null,
        };

        try {
            await eventBus.publish(EventFactory.create(ROUTING_KEYS.OPERATOR.COLLECTION_UPDATED, SERVICES.OPERATOR, payload));
        } catch (error) {
            // Le payment-service peut toujours relire le statut via
            // GET /collections/payment/:payment_id.
            logger.error(`Publication du statut de la collecte ${collection.id} impossible`, error);
        }
    }

    private static async logEvent(collectionId: string, type: string, httpStatus: number | null, payload: unknown) {
        await prisma.operatorCollectionEvent.create({
            data: {
                collection_id: collectionId,
                type,
                http_status: httpStatus,
                payload: (payload ?? undefined) as Prisma.InputJsonValue | undefined,
            },
        });
    }

    static toView(collection: CollectionWithOperator) {
        return {
            id: collection.id,
            payment_id: collection.payment_id,
            operator_code: collection.operator.code,
            environment: collection.environment,
            amount: collection.amount,
            currency: collection.currency,
            operator_currency: collection.operator_currency,
            payer_msisdn: collection.payer_msisdn,
            status: collection.status,
            provider_status: collection.provider_status,
            provider_transaction_id: collection.provider_transaction_id,
            failure_reason: collection.failure_reason,
            completed_at: collection.completed_at,
            created_at: collection.created_at,
        };
    }
}
