import rabbitmq from "../config/rabbitmq.js";

import { EXCHANGES } from "../constants/exchanges.js";

import { Event } from "../interfaces/event.interface.js";

interface PublishOptions {

    priority?: number;

    expiration?: number;

    routingKey?: string;

}

class Publisher {

    async publish<T>(
        event: Event<T>,
        options?: PublishOptions
    ): Promise<void> {

        const channel = rabbitmq.getChannel();

        const routingKey =
            options?.routingKey ??
            event.type;

        const published = channel.publish(

            EXCHANGES.MAIN,

            routingKey,

            Buffer.from(JSON.stringify(event)),

            {

                persistent: event.metadata.persistent,

                contentType: event.metadata.contentType,

                priority:
                    options?.priority ??
                    event.metadata.priority,

                expiration:
                    options?.expiration?.toString() ??
                    event.metadata.ttl?.toString(),

                mandatory: true,

                messageId: event.id,

                correlationId: event.correlationId,

                timestamp: new Date(event.occurredAt).getTime(),

                type: event.type,

                appId: event.source,

                headers: {

                    retryCount: event.metadata.retryCount,

                    traceId: event.traceId,

                    version: event.version,

                },

            }

        );

        console.log(
            ` Event publié : ${event.type} -> ${routingKey}`
        );

        console.log(`Publish returned : ${published}`);

        await channel.waitForConfirms();

        console.log(" RabbitMQ a confirmé la réception du message.");

    }

}

export default new Publisher();