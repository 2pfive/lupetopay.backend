import {
    QUEUES,
    ROUTING_KEYS
} from "@lupetopay/event-bus";

import { eventBus } from "../../config/config";

export async function startPartnerCreatedConsumer() {

    await eventBus.subscribe(
        QUEUES.AUTH,
        ROUTING_KEYS.PARTNER.CREATED,
        async (event) => {
            console.log("💫💫💫évenement reçu partenaire créé", event);
            
        }
    )
}