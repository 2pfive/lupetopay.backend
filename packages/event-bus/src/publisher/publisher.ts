import rabbitmq from "../config/rabbitmq.js";

import { EXCHANGES } from "../constants/exchanges.js";

import { Event } from "../interfaces/event.interface.js";

class Publisher {

    async publish<T>(event: Event<T>): Promise<void> {

        const channel = rabbitmq.getChannel();

        channel.publish(

            EXCHANGES.MAIN,

            event.type,

            Buffer.from(JSON.stringify(event)),

            {

                persistent: true,

                contentType: "application/json",

            }

        );

        console.log(` Event publié : ${event.type}`);

    }

}

export default new Publisher();