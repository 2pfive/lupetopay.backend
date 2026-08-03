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

            console.log(" Message reçu :");

            console.log(event);

        }

    );

    console.log("👂 Subscriber en attente...");

}

main().catch(console.error);