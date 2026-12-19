import publisher from "./publisher/publisher.js";
import subscriber, { type DeliveryContext } from "./subscriber/subscriber.js";
import rabbitmq from "./config/rabbitmq.js";
import topologyManager from "./topology/TopologyManager.js";

import { Event } from "./interfaces/event.interface.js";

export class EventBus {

    /**
     * Initialise RabbitMQ
     * et crée automatiquement toute la topologie.
     */
    async initialize(): Promise<void> {

        await rabbitmq.connect();

        await topologyManager.initialize();

        console.log("🚀 EventBus initialized.");

    }

    /**
     * Publication d'un événement.
     */
    async publish<T>(event: Event<T>): Promise<void> {

        await publisher.publish(event);

    }

    /**
     * Souscription à une queue.
     */
    async subscribe<T>(
        queue: string,
        routingKey: string,
        callback: (event: Event<T>, context: DeliveryContext) => Promise<void> | void
    ): Promise<void> {

        await subscriber.subscribe(

            queue,

            routingKey,

            callback

        );

    }

}