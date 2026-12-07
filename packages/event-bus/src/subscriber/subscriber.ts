import rabbitmq from "../config/rabbitmq.js";

import publisher from "../publisher/publisher.js";

import { Event } from "../interfaces/event.interface.js";

/** Informations de livraison RabbitMQ, transmises en second argument au callback. */
export interface DeliveryContext {
    /** clé de routage du message reçu (ex. payment.created, payment.retry, payment.dlq) */
    routingKey: string;
    redelivered: boolean;
}

import { EventValidator } from "../validator/EventValidator.js";

import { RetryManager } from "../retry/RetryManager.js";
import { RetryAction } from "../retry/RetryAction.js";

class Subscriber {

    async subscribe<T>(
        queue: string,
        routingKey: string,
        callback: (event: Event<T>, context: DeliveryContext) => Promise<void> | void
    ): Promise<void> {

        const channel = rabbitmq.getChannel();

        console.log(` En attente des messages sur : ${queue}`);

        await channel.consume(

            queue,

            async (message) => {

                if (!message) {
                    return;
                }

                let event: Event<T> | undefined;

                try {

                    event = JSON.parse(
                        message.content.toString()
                    ) as Event<T>;

                    EventValidator.validate(event);

                    await callback(event, { routingKey: message.fields.routingKey, redelivered: message.fields.redelivered });

                    channel.ack(message);

                    console.log(
                        ` Message traité : ${event.type}`
                    );

                } catch (error) {

                    console.error(
                        " Erreur lors du traitement :",
                        error
                    );

                    if (!event) {

                        channel.nack(message, false, false);

                        return;

                    }

                    const result = RetryManager.evaluate(event);

                    switch (result.action) {

                        case RetryAction.RETRY:

                            await publisher.publish(

                                result.event,

                                {

                                    routingKey:
                                        this.toRetryRoutingKey(
                                            routingKey
                                        ),

                                    expiration:
                                        result.delay,

                                }

                            );

                            console.warn(

                                ` Retry ${result.event.metadata.retryCount}/${RetryManager.getMaxRetry()}`

                            );

                            channel.ack(message);

                            break;

                        case RetryAction.DLQ:

                            await publisher.publish(

                                result.event,

                                {

                                    routingKey:
                                        this.toDlqRoutingKey(
                                            routingKey
                                        ),

                                }

                            );

                            console.error(
                                " Message envoyé vers la DLQ."
                            );

                            channel.ack(message);

                            break;

                        case RetryAction.DROP:

                            console.warn(
                                " Message abandonné."
                            );

                            channel.ack(message);

                            break;

                    }

                }

            },

            {

                noAck: false,

            }

        );

    }

    /**
     * À remplacer plus tard par un RoutingKeyResolver.
     */
    private toRetryRoutingKey(
        routingKey: string
    ): string {

        const domain = routingKey.split(".")[0];

        return `${domain}.retry`;

    }

    /**
     * À remplacer plus tard par un RoutingKeyResolver.
     */
    private toDlqRoutingKey(
        routingKey: string
    ): string {

        const domain = routingKey.split(".")[0];

        return `${domain}.dlq`;

    }

}

export default new Subscriber();