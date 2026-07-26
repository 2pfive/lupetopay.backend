import rabbitmq from "../config/rabbitmq.js";

import { EXCHANGES } from "../constants/exchanges.js";

import { Event } from "../interfaces/event.interface.js";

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

            if (!message) return;

            try {

                const event: Event<T> =
                    JSON.parse(message.content.toString());

                await callback(event);

                channel.ack(message);

            } catch (error) {

                console.error(error);

                channel.nack(message, false, false);

            }

        });

    }

}

export default new Subscriber();