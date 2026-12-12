import { AppError, logger } from "@app/shared";
import { describeFailure } from "./failure-messages";
import { EventFactory, ROUTING_KEYS, SERVICES } from "@lupetopay/event-bus";
import { config, eventBus } from "../config/config";
import { prisma } from "../lib/prisma.client";
import { OperatorClient, OperatorClientError, type OperatorCollection } from "../clients/operator.client";
import { AppErrorWithData } from "../middlewares/error";
import type { MerchantContext } from "../middlewares/merchant-auth";
import type { Payment, Prisma } from "../generated/prisma/client";
import type { payment_status } from "../generated/prisma/enums";
import { validateCreatePayment } from "./payment.validation";

type Source = "API" | "OPERATOR_EVENT" | "RECONCILIATION";

const FINAL_STATUSES: payment_status[] = ["SUCCESSFUL", "FAILED", "EXPIRED"];

export function isFinal(status: payment_status) {
    return FINAL_STATUSES.includes(status);
}

export class PaymentService {

    // =====================================================
    // CREATION
    // =====================================================

    /**
     * Crée un paiement et l'envoie à l'opérateur.
     * Idempotent par (application, merchant_reference) : un rejeu identique
     * renvoie le paiement existant au lieu de débiter deux fois le payeur.
     */
    static async create(merchant: MerchantContext, body: unknown): Promise<{ payment: Payment; created: boolean }> {
        const input = validateCreatePayment(body);

        const existing = await PaymentService.findByReference(merchant.application_id, input.merchant_reference);
        if (existing) return { payment: PaymentService.assertSameRequest(existing, input), created: false };

        let payment: Payment;
        try {
            payment = await prisma.payment.create({
                data: {
                    application_id: merchant.application_id,
                    workspace_id: merchant.workspace_id,
                    api_key_id: merchant.api_key_id,
                    environment: merchant.environment,
                    merchant_reference: input.merchant_reference,
                    amount: input.amount,
                    currency: input.currency,
                    payer_msisdn: input.payer_msisdn,
                    payer_first_name: input.payer_first_name,
                    payer_last_name: input.payer_last_name,
                    payer_email: input.payer_email,
                    operator_code: input.operator_code,
                    description: input.description,
                    metadata: input.metadata as Prisma.InputJsonValue | undefined,
                    history: { create: { to_status: "PENDING", source: "API" } },
                },
            });
        } catch (error: any) {
            // Deux requêtes simultanées avec la même référence : la seconde récupère la première.
            if (error?.code === "P2002") {
                const raced = await PaymentService.findByReference(merchant.application_id, input.merchant_reference);
                if (raced) return { payment: PaymentService.assertSameRequest(raced, input), created: false };
            }
            throw error;
        }

        await PaymentService.publish(ROUTING_KEYS.PAYMENT.CREATED, payment);

        return { payment: await PaymentService.dispatch(payment, "API"), created: true };
    }

    private static findByReference(applicationId: string, reference: string) {
        return prisma.payment.findUnique({
            where: { application_id_merchant_reference: { application_id: applicationId, merchant_reference: reference } },
        });
    }

    private static assertSameRequest(existing: Payment, input: ReturnType<typeof validateCreatePayment>) {
        const same = existing.amount.toFixed(0) === input.amount && existing.currency === input.currency;
        if (!same) {
            throw new AppError(
                "merchant_reference déjà utilisée pour un paiement différent",
                409, "DUPLICATE_REFERENCE",
            );
        }
        return existing;
    }

    /**
     * Envoie (ou renvoie) le paiement à l'operator-service.
     * Sans risque de double débit : l'operator-service est idempotent par payment_id.
     */
    static async dispatch(payment: Payment, source: Source): Promise<Payment> {
        await prisma.payment.update({ where: { id: payment.id }, data: { dispatch_attempts: { increment: 1 } } });

        let collection: OperatorCollection;
        try {
            collection = await OperatorClient.initiateCollection({
                payment_id: payment.id,
                amount: payment.amount.toFixed(0),
                currency: payment.currency,
                msisdn: payment.payer_msisdn,
                payer_first_name: payment.payer_first_name ?? undefined,
                payer_last_name: payment.payer_last_name ?? undefined,
                payer_email: payment.payer_email ?? undefined,
                environment: payment.environment,
                operator_code: payment.operator_code ?? undefined,
                payer_message: payment.description ?? undefined,
                payee_note: payment.merchant_reference,
            });
        } catch (error) {
            if (!(error instanceof OperatorClientError)) throw error;

            if (!error.rejected) {
                // Operator-service injoignable : le paiement reste PENDING, le job réessaiera.
                logger.warn(`Paiement ${payment.id} non transmis à l'opérateur, nouvel essai différé`, { error: error.message });
                return payment;
            }

            const failed = await PaymentService.transition(payment, "FAILED", source, {
                failure_code: error.code ?? "OPERATOR_REJECTED",
                failure_reason: error.message,
            });
            throw new AppErrorWithData(
                error.message,
                error.http_status ?? 422,
                error.code ?? "OPERATOR_REJECTED",
                PaymentService.toView(failed),
            );
        }

        return PaymentService.applyCollection(payment, collection, source);
    }

    // =====================================================
    // STATUT
    // =====================================================

    /** Répercute l'état d'une collecte opérateur sur le paiement. */
    static async applyCollection(payment: Payment, collection: OperatorCollection, source: Source): Promise<Payment> {
        if (isFinal(payment.status)) return payment;

        const operatorData = {
            operator_code: collection.operator_code,
            operator_collection_id: collection.id,
            payer_msisdn: collection.payer_msisdn ?? payment.payer_msisdn,
            operator_transaction_id: collection.provider_transaction_id,
        };

        switch (collection.status) {
            case "PENDING":
                return payment.status === "PENDING"
                    ? PaymentService.transition(payment, "PROCESSING", source, operatorData)
                    : payment;
            case "SUCCESSFUL":
                return PaymentService.transition(payment, "SUCCESSFUL", source, operatorData);
            case "FAILED": {
                // MoMo donne le motif sous forme de code (ex: INTERNAL_PROCESSING_ERROR,
                // APPROVAL_REJECTED) : c'est lui qui est utile au marchand, pas "FAILED".
                const reasonIsCode = !!collection.failure_reason && /^[A-Z][A-Z0-9_]{2,49}$/.test(collection.failure_reason);
                return PaymentService.transition(payment, "FAILED", source, {
                    ...operatorData,
                    failure_code: reasonIsCode ? collection.failure_reason : collection.provider_status ?? "OPERATOR_FAILED",
                    failure_reason: collection.failure_reason,
                });
            }
            case "EXPIRED":
                return PaymentService.transition(payment, "EXPIRED", source, {
                    ...operatorData,
                    failure_code: "EXPIRED",
                    failure_reason: collection.failure_reason,
                });
        }
    }

    /**
     * Changement de statut conditionné au statut courant : si un autre traitement
     * (événement, job, API) est passé avant, rien n'est écrit ni publié deux fois.
     */
    private static async transition(
        payment: Payment,
        to: payment_status,
        source: Source,
        data: Prisma.PaymentUpdateManyMutationInput = {},
    ): Promise<Payment> {
        const final = isFinal(to);
        const { count } = await prisma.payment.updateMany({
            where: { id: payment.id, status: payment.status },
            data: { ...data, status: to, ...(final ? { completed_at: new Date() } : {}) },
        });

        const current = await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } });
        if (count === 0) {
            // Statut en mémoire périmé mais paiement encore ouvert : on rejoue sur l'état réel.
            const canRetry = !isFinal(current.status) && current.status !== payment.status && current.status !== to;
            return canRetry ? PaymentService.transition(current, to, source, data) : current;
        }

        await prisma.paymentStatusHistory.create({
            data: {
                payment_id: payment.id,
                from_status: payment.status,
                to_status: to,
                source,
                reason: typeof data.failure_reason === "string" ? data.failure_reason : null,
            },
        });

        if (to === "SUCCESSFUL") await PaymentService.publish(ROUTING_KEYS.PAYMENT.COMPLETED, current);
        else if (final) await PaymentService.publish(ROUTING_KEYS.PAYMENT.FAILED, current);

        return current;
    }

    // =====================================================
    // LECTURE (marchand)
    // =====================================================

    static async getForMerchant(merchant: MerchantContext, id: string) {
        let payment = await prisma.payment.findFirst({
            where: { id, application_id: merchant.application_id, environment: merchant.environment },
        });
        if (!payment) throw new AppError("Paiement introuvable", 404, "PAYMENT_NOT_FOUND");

        // Filet de sécurité si l'événement opérateur n'est pas (encore) arrivé.
        if (payment.status === "PROCESSING" && Date.now() - payment.updated_at.getTime() > config.status_check_after_ms) {
            payment = await PaymentService.syncWithOperator(payment);
        }
        return payment;
    }

    static async listForMerchant(merchant: MerchantContext, query: Record<string, unknown>) {
        const page = Math.max(1, Number(query.page) || 1);
        const page_size = Math.min(100, Math.max(1, Number(query.page_size) || 20));
        const status = typeof query.status === "string" ? query.status.toUpperCase() : undefined;
        if (status && !["PENDING", "PROCESSING", "SUCCESSFUL", "FAILED", "EXPIRED"].includes(status)) {
            throw new AppError("status invalide", 400, "VALIDATION_ERROR");
        }

        const where: Prisma.PaymentWhereInput = {
            application_id: merchant.application_id,
            environment: merchant.environment,
            ...(status ? { status: status as payment_status } : {}),
        };

        const [items, total] = await Promise.all([
            prisma.payment.findMany({ where, orderBy: { created_at: "desc" }, skip: (page - 1) * page_size, take: page_size }),
            prisma.payment.count({ where }),
        ]);

        return { items: items.map(PaymentService.toView), page, page_size, total };
    }

    /** Relit la collecte côté operator-service et l'applique. */
    static async syncWithOperator(payment: Payment): Promise<Payment> {
        try {
            const collection = await OperatorClient.getCollection(payment.id, true);
            return collection ? PaymentService.applyCollection(payment, collection, "RECONCILIATION") : payment;
        } catch (error) {
            logger.warn(`Synchronisation du paiement ${payment.id} impossible`, { error: (error as Error).message });
            return payment;
        }
    }

    // =====================================================
    // UTILITAIRES
    // =====================================================

    private static async publish(routingKey: string, payment: Payment) {
        try {
            await eventBus.publish(EventFactory.create(routingKey, SERVICES.PAYMENT, { ...PaymentService.toView(payment), workspace_id: payment.workspace_id }));
        } catch (error) {
            logger.error(`Publication de l'événement ${routingKey} impossible pour ${payment.id}`, error);
        }
    }

    /** Représentation publique (API marchand et événements). */
    static toView(payment: Payment) {
        return {
            id: payment.id,
            merchant_reference: payment.merchant_reference,
            status: payment.status,
            amount: payment.amount.toFixed(0),
            currency: payment.currency,
            payer: { msisdn: payment.payer_msisdn },
            operator: payment.operator_code,
            description: payment.description,
            metadata: payment.metadata,
            environment: payment.environment,
            failure: payment.failure_code ? describeFailure(payment.failure_code, payment.failure_reason) : null,
            operator_transaction_id: payment.operator_transaction_id,
            application_id: payment.application_id,
            created_at: payment.created_at,
            completed_at: payment.completed_at,
        };
    }
}
