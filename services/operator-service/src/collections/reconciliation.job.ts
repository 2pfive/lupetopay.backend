import { logger } from "@app/shared";
import { config } from "../config/config";
import { CollectionService } from "./collection.service";

/**
 * Polling des collectes en attente.
 * Indispensable : en local MoMo ne peut pas joindre le callback, et en
 * production un callback peut être perdu.
 */
export function startReconciliationJob() {
    let running = false;

    const timer = setInterval(async () => {
        if (running) return; // pas de passes concurrentes si l'opérateur est lent
        running = true;
        try {
            const checked = await CollectionService.reconcilePending();
            if (checked > 0) logger.info(`Réconciliation : ${checked} collecte(s) vérifiée(s)`);
        } catch (error) {
            logger.error("Échec de la passe de réconciliation", error);
        } finally {
            running = false;
        }
    }, config.reconciliation_interval_ms);

    return () => clearInterval(timer);
}
