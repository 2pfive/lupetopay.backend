import { logger } from "@app/shared";
import { QUEUES, ROUTING_KEYS, type Event } from "@lupetopay/event-bus";
import { eventBus } from "../config/config";
import { prisma } from "../lib/prisma.client";
import type { OperatorCollection } from "../clients/operator.client";
import { PaymentService } from "./payment.service";

/**
 * Consomme les mises à jour de collecte publiées par l'operator-service.
 *
 * Deux particularités de l'event-bus actuel :
 * - un subscriber reçoit TOUS les messages de la queue (payment.queue reçoit
 *   aussi payment.created/completed/failed) : on filtre donc sur `event.type` ;
 * - la routing key passée à subscribe() sert uniquement à choisir la file de
 *   retry (`<domaine>.retry`) : elle doit être du domaine "payment" pour que les
 *   messages en échec reviennent dans payment.queue et non dans operator.queue.
 */
export async function startOperatorCollectionConsumer() {
    await eventBus.subscribe<OperatorCollection>(
        QUEUES.PAYMENT,
        ROUTING_KEYS.PAYMENT.CREATED,
        async (event: Event<OperatorCollection>) => {
            if (event.type !== ROUTING_KEYS.OPERATOR.COLLECTION_UPDATED) return;

            const collection = event.payload;
            const payment = await prisma.payment.findUnique({ where: { id: collection.payment_id } });

            if (!payment) {
                logger.warn(`Collecte ${collection.id} reçue pour un paiement inconnu ${collection.payment_id}`);
                return;
            }

            await PaymentService.applyCollection(payment, collection, "OPERATOR_EVENT");
        },
    );
}
