import crypto from "node:crypto";
import axios from "axios";
import { logger } from "../config";
import { prisma } from "../database/prisma";
import { MerchantAppClient } from "../clients/merchant-app.client";
import type { WebhookDelivery } from "../generated/prisma/client";
import { assertWebhookUrl, guardedAgents, privateTargetsAllowed } from "./webhook.guard";

export type WebhookEventType = "payment.completed" | "payment.failed" | "payment.expired";

const EVENT_BY_STATUS: Record<string, WebhookEventType> = {
    SUCCESSFUL: "payment.completed",
    FAILED: "payment.failed",
    EXPIRED: "payment.expired",
};

/** Délai avant chaque nouvelle tentative (après la 1re, 2e… tentative) ; au-delà, l'envoi est abandonné. */
const BACKOFF_MS = [30_000, 2 * 60_000, 10 * 60_000, 60 * 60_000, 6 * 60 * 60_000];
const MAX_ATTEMPTS = BACKOFF_MS.length + 1;
const REQUEST_TIMEOUT_MS = 10_000;
/** Pendant un envoi, la livraison est « réservée » pour qu'une autre passe ne l'envoie pas en double. */
const LEASE_MS = 2 * 60_000;

const agents = guardedAgents(privateTargetsAllowed());

export const webhookEventFor = (status: string): WebhookEventType | null => EVENT_BY_STATUS[status] ?? null;

/** En-tête de signature : t=<horodatage>,v1=<HMAC-SHA256 hex de « <horodatage>.<corps> »>. */
export function signPayload(secret: string, timestamp: number, body: string): string {
    const digest = crypto.createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
    return `t=${timestamp},v1=${digest}`;
}

export const WebhookService = {

    /**
     * Prépare l'envoi du webhook d'un paiement terminé. Sans URL de webhook sur l'application, rien
     * n'est fait. Un seul envoi par paiement et par événement (idempotent).
     */
    async enqueue(view: { id: string; application_id: string; environment: string; status: string; [key: string]: unknown }) {
        const eventType = webhookEventFor(view.status);
        if (!eventType) return;

        const application = await MerchantAppClient.getApplication(view.application_id);
        if (!application.webhook_url) return;

        const id = crypto.randomUUID();
        const payload = { id, type: eventType, created_at: new Date().toISOString(), data: view };

        let refusal: string | null = null;
        try {
            assertWebhookUrl(application.webhook_url, view.environment);
        } catch (error) {
            refusal = (error as Error).message;
        }

        try {
            await prisma.webhookDelivery.create({
                data: {
                    id,
                    payment_id: view.id,
                    application_id: view.application_id,
                    environment: view.environment,
                    event_type: eventType,
                    url: application.webhook_url,
                    payload: JSON.parse(JSON.stringify(payload)),
                    ...(refusal ? { status: "FAILED", last_error: refusal } : {}),
                },
            });
        } catch (error: any) {
            if (error?.code === "P2002") return; // déjà enregistré pour ce paiement
            throw error;
        }

        if (!refusal) await WebhookService.attempt(id);
    },

    /** Livraisons à envoyer ou à réessayer : appelée par la tâche périodique. */
    async processDue(limit = 20) {
        const due = await prisma.webhookDelivery.findMany({
            where: { status: "PENDING", next_attempt_at: { lte: new Date() } },
            orderBy: { next_attempt_at: "asc" },
            take: limit,
        });
        for (let i = 0; i < due.length; i += 5) {
            await Promise.allSettled(due.slice(i, i + 5).map((delivery) => WebhookService.attempt(delivery.id)));
        }
    },

    /** Une tentative d'envoi ; réserve la livraison d'abord, planifie la suivante en cas d'échec. */
    async attempt(deliveryId: string) {
        const claimed = await prisma.webhookDelivery.updateMany({
            where: { id: deliveryId, status: "PENDING", next_attempt_at: { lte: new Date() } },
            data: { next_attempt_at: new Date(Date.now() + LEASE_MS) },
        });
        if (claimed.count === 0) return;

        const delivery = await prisma.webhookDelivery.findUniqueOrThrow({ where: { id: deliveryId } });
        const outcome = await WebhookService.send(delivery);
        const attempts = delivery.attempts + 1;

        if (outcome.ok) {
            await prisma.webhookDelivery.update({
                where: { id: deliveryId },
                data: { status: "DELIVERED", attempts, delivered_at: new Date(), last_http_status: outcome.status, last_error: null },
            });
            return;
        }

        const exhausted = attempts >= MAX_ATTEMPTS;
        await prisma.webhookDelivery.update({
            where: { id: deliveryId },
            data: {
                attempts,
                status: exhausted ? "FAILED" : "PENDING",
                next_attempt_at: new Date(Date.now() + (BACKOFF_MS[attempts - 1] ?? BACKOFF_MS[BACKOFF_MS.length - 1])),
                last_http_status: outcome.status ?? null,
                last_error: outcome.error,
            },
        });
        if (exhausted) logger.warn(`Webhook ${deliveryId} abandonné après ${attempts} tentatives : ${outcome.error}`);
    },

    async send(delivery: WebhookDelivery): Promise<{ ok: true; status: number } | { ok: false; status?: number; error: string }> {
        try {
            assertWebhookUrl(delivery.url, delivery.environment);

            const { secret } = await MerchantAppClient.getWebhookSecret(delivery.application_id);
            const body = JSON.stringify(delivery.payload);
            const timestamp = Math.floor(Date.now() / 1000);

            const response = await axios.post(delivery.url, body, {
                timeout: REQUEST_TIMEOUT_MS,
                maxRedirects: 0, // une redirection pourrait mener vers une adresse interne
                validateStatus: () => true,
                httpAgent: agents.httpAgent,
                httpsAgent: agents.httpsAgent,
                headers: {
                    "Content-Type": "application/json",
                    "User-Agent": "LupetoPay-Webhooks/1.0",
                    "LupetoPay-Event": delivery.event_type,
                    "LupetoPay-Delivery": delivery.id,
                    "LupetoPay-Signature": signPayload(secret, timestamp, body),
                },
            });

            if (response.status >= 200 && response.status < 300) return { ok: true, status: response.status };
            return { ok: false, status: response.status, error: `Le serveur a répondu HTTP ${response.status}` };
        } catch (error: any) {
            return { ok: false, error: String(error?.message ?? error).slice(0, 300) };
        }
    },
};
