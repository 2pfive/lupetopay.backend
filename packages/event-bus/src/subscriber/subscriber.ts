import rabbitmq from "../config/rabbitmq.js";

import publisher from "../publisher/publisher.js";

import { EXCHANGES } from "../constants/exchanges.js";

import { Event } from "../interfaces/event.interface.js";

import { EventValidator } from "../validator/EventValidator.js";

import { RetryManager } from "../retry/RetryManager.js";

class Subscriber {

    async subscribe<T>(
        queue: string,
        routingKey: string,
        callback: (event: Event<T>) => Promise<void> | void
    ): Promise<void> {

        const channel = rabbitmq.getChannel();

        await channel.assertQueue(queue, {
            durable: true,
        });

        await channel.bindQueue(
            queue,
            EXCHANGES.MAIN,
            routingKey
        );

        console.log(` En attente de : ${routingKey}`);

        channel.consume(queue, async (message) => {

            if (!message) {
                return;
            }

            let event: Event<T> | undefined;

            try {

                const content = message.content.toString();

                event = JSON.parse(content) as Event<T>;

                EventValidator.validate(event);

                await callback(event);

                channel.ack(message);

            } catch (error) {

                console.error(" Erreur lors du traitement du message :", error);

                if (event && RetryManager.canRetry(event)) {

                    const retryEvent = RetryManager.increment(event);

                    await publisher.publish(retryEvent);

                    console.warn(
                        ` Retry ${retryEvent.metadata.retryCount}/${RetryManager.getMaxRetry()} : ${retryEvent.type}`
                    );

                    channel.ack(message);

                    return;

                }

                console.error(" Nombre maximum de tentatives atteint.");

                channel.nack(message, false, false);

            }

        });

    }

}

export default new Subscriber();