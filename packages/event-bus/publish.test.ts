import { EventBus } from "./src/EventBus.js";
import { EventFactory } from "./src/factory/EventFactory.js";
import { ROUTING_KEYS } from "./src/constants/routingKeys.js";

async function main() {

    const eventBus = new EventBus();

    await eventBus.initialize();

    const event = EventFactory.create(

        ROUTING_KEYS.PAYMENT.CREATED,

        "payment-service",

        {

            paymentId: "PAY-001",

            amount: 25000,

            currency: "XAF",

        }

    );

    await eventBus.publish(event);

    console.log("✅ Event publié.");

    process.exit(0);

}

main().catch(console.error);