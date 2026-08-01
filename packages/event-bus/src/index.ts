import rabbitmq from "./config/rabbitmq.js";

import publisher from "./publisher/publisher.js";

import subscriber from "./subscriber/subscriber.js";

import { EventFactory } from "./factory/EventFactory.js";

import { QUEUES } from "./constants/queues.js";

import { ROUTING_KEYS } from "./constants/routingKeys.js";

import { PaymentCompletedPayload } from "./events/payment/PaymentCompletedPayload.js";

export * from "./retry/RetryManager.js";

export * from "./interfaces/metadata.interface.js";

export * from "./validator/EventValidator.js";

export * from "./constants/services.js";

export * from "./constants/version.js";

export * from "./exceptions/EventBusException.js";

export * from "./exceptions/InvalidEventException.js";

export * from "./exceptions/SerializationException.js";

export * from "./exceptions/RabbitMQException.js";

export * from "./topology/index.js";

export * from "./retry/RetryPolicy.js";


async function bootstrap() {

    await rabbitmq.connect();

    await subscriber.subscribe<PaymentCompletedPayload>(
        QUEUES.NOTIFICATION,
        ROUTING_KEYS.PAYMENT.COMPLETED,
        async (event) => {

            console.log(event);

        }
    );

    const event = EventFactory.create<PaymentCompletedPayload>(

        ROUTING_KEYS.PAYMENT.COMPLETED,

        "payment-service",

        {

            paymentId: "PAY-001",

            transactionId: "TRX-001",

            amount: 25000,

            currency: "XAF",

            partnerId: "MTN",

            customerId: "CUS-001",

        }

    );

    await publisher.publish(event);

}

bootstrap();