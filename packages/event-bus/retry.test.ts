import { EventBus } from "./src/EventBus.js";
import { QUEUES } from "./src/constants/queues.js";
import { ROUTING_KEYS } from "./src/constants/routingKeys.js";

async function main() {

    const eventBus = new EventBus();

    await eventBus.initialize();

    await eventBus.subscribe(

        QUEUES.PAYMENT,

        ROUTING_KEYS.PAYMENT.CREATED,

        async (event) => {

            console.log("📥 Message reçu :");

            console.log(event);

            throw new Error("Simulation d'une erreur de traitement");

        }

    );

    console.log("🔄 Retry Test lancé...");

}

main().catch(console.error);