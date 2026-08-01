import rabbitmq from "../config/rabbitmq.js";

import { EXCHANGES } from "../constants/exchanges.js";

import { Event } from "../interfaces/event.interface.js";

interface PublishOptions {

    priority?: number;

    expiration?: number;

}

class Publisher {

    async publish<T>(
        event: Event<T>,
        options?: PublishOptions
    ): Promise<void> {

        const channel = rabbitmq.getChannel();

        channel.publish(

            EXCHANGES.MAIN,

            event.type,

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

        console.log(` Event publié : ${event.type}`);

    }

}

export default new Publisher();