import axios from "axios";
import { logger, services } from "../config";
import { WebhookService } from "./webhook.service";

/** Représentation du paiement publiée par payment-service (avec le workspace, jamais renvoyé au marchand). */
export interface PaymentEventPayload {
    id: string;
    merchant_reference: string;
    status: string;
    amount: string;
    currency: string;
    environment: string;
    application_id: string;
    workspace_id?: string | null;
    failure: { reason: string } | null;
    [key: string]: unknown;
}

const TITLES: Record<string, string> = {
    SUCCESSFUL: "Paiement réussi",
    FAILED: "Paiement échoué",
    EXPIRED: "Paiement expiré",
};

/** 15000 + XAF -> « 15 000 XAF ». */
function formatAmount(amount: string, currency: string): string {
    const value = Number(amount);
    if (Number.isNaN(value)) return `${amount} ${currency}`;
    return `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(value).replace(/\u202f|\u00a0/g, " ")} ${currency}`;
}

/**
 * Notification dans le dashboard du workspace quand un paiement de production se termine.
 * Les paiements de test (sandbox) ne notifient pas : ils passeraient en masse pendant l'intégration.
 */
async function notifyDashboard(payment: PaymentEventPayload) {
    if (payment.environment !== "PRODUCTION" || !payment.workspace_id || !TITLES[payment.status]) return;

    const message = [
        `${formatAmount(payment.amount, payment.currency)} · référence ${payment.merchant_reference}`,
        payment.status !== "SUCCESSFUL" && payment.failure ? payment.failure.reason : null,
    ].filter(Boolean).join(" — ");

    await axios.post(`${services.authUrl}/internal/notifications`, {
        workspace_id: payment.workspace_id,
        category: "PAYMENT",
        title: TITLES[payment.status],
        message,
        link: "/dashboard/transactions",
        email: false,
    }, { timeout: 10_000, headers: { "x-service-secret": services.internalSecret } });
}

/**
 * Paiement terminé : prévient le marchand par webhook et dans son dashboard. Les deux sont
 * indépendants ; une erreur est relancée (le message est rejoué par le bus) seulement si le
 * webhook n'a pas pu être enregistré, la notification du dashboard n'étant jamais bloquante.
 */
export async function handlePaymentEvent(payment: PaymentEventPayload): Promise<void> {
    const { workspace_id: _workspace, ...data } = payment;

    const results = await Promise.allSettled([
        WebhookService.enqueue(data as typeof data & { id: string; application_id: string; environment: string; status: string }),
        notifyDashboard(payment),
    ]);

    if (results[1].status === "rejected") {
        logger.error({ err: (results[1].reason as Error)?.message }, `Notification du paiement ${payment.id} non envoyée`);
    }
    if (results[0].status === "rejected") throw results[0].reason;
}
