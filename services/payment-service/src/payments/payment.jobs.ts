import { logger } from "@app/shared";
import { config } from "../config/config";
import { prisma } from "../lib/prisma.client";
import { PaymentService } from "./payment.service";

/**
 * Filets de sécurité périodiques :
 * 1. PENDING : l'operator-service était injoignable à la création -> nouvel envoi
 *    (idempotent par payment_id, donc sans risque de double débit) ;
 * 2. PROCESSING sans nouvelle depuis un moment : l'événement a pu être perdu ->
 *    relecture du statut auprès de l'operator-service.
 */
async function runOnce() {
    const now = Date.now();

    const undispatched = await prisma.payment.findMany({
        where: { status: "PENDING", updated_at: { lt: new Date(now - config.dispatch_retry_after_ms) } },
        orderBy: { created_at: "asc" },
        take: 50,
    });

    for (const payment of undispatched) {
        try {
            if (now - payment.created_at.getTime() > config.dispatch_max_age_ms) {
                // On ne passe pas en échec à l'aveugle : la demande a pu atteindre l'opérateur.
                // On relit d'abord la collecte ; sans réponse, une intervention manuelle s'impose.
                const synced = await PaymentService.syncWithOperator(payment);
                if (synced.status === "PENDING") {
                    logger.error(`Paiement ${payment.id} toujours non transmis après ${payment.dispatch_attempts} tentatives`);
                    await prisma.payment.update({ where: { id: payment.id }, data: { updated_at: new Date() } });
                }
                continue;
            }
            await PaymentService.dispatch(payment, "RECONCILIATION");
        } catch (error) {
            // Rejet définitif déjà enregistré (FAILED) par dispatch.
            logger.warn(`Relance du paiement ${payment.id} : ${(error as Error).message}`);
        }
    }

    const stalled = await prisma.payment.findMany({
        where: { status: "PROCESSING", updated_at: { lt: new Date(now - config.status_check_after_ms) } },
        orderBy: { updated_at: "asc" },
        take: 100,
    });

    for (const payment of stalled) {
        const synced = await PaymentService.syncWithOperator(payment);
        if (synced.status === "PROCESSING") {
            // Repousse la prochaine vérification de ce paiement.
            await prisma.payment.update({ where: { id: payment.id }, data: { updated_at: new Date() } });
        }
    }
}

export function startPaymentJobs() {
    let running = false;
    const timer = setInterval(async () => {
        if (running) return;
        running = true;
        try {
            await runOnce();
        } catch (error) {
            logger.error("Échec de la passe de réconciliation des paiements", error);
        } finally {
            running = false;
        }
    }, config.jobs_interval_ms);

    return () => clearInterval(timer);
}
