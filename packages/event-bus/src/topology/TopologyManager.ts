import rabbitmq from "../config/rabbitmq.js";

import { ExchangeTopology } from "./ExchangeTopology.js";
import { QueueTopology } from "./QueueTopology.js";
import { BindingTopology } from "./BindingTopology.js";

export class TopologyManager {

    async initialize(): Promise<void> {

        const channel = rabbitmq.getChannel();

        console.log(" Initialisation de la topologie RabbitMQ...");

        // ==========================
        // Exchanges
        // ==========================

        for (const exchange of ExchangeTopology.getAll()) {

            await channel.assertExchange(

                exchange.name,

                exchange.type,

                {

                    durable: exchange.durable,

                }

            );

        }

        // ==========================
        // Queues
        // ==========================

        for (const queue of QueueTopology.getAll()) {

            const args: Record<string, unknown> = {};

            if (queue.maxPriority !== undefined) {

                args["x-max-priority"] = queue.maxPriority;

            }

            if (queue.deadLetterExchange) {

                args["x-dead-letter-exchange"] = queue.deadLetterExchange;

            }

            if (queue.deadLetterRoutingKey) {

                args["x-dead-letter-routing-key"] =
                    queue.deadLetterRoutingKey;

            }

            if (queue.messageTtl !== undefined) {

                args["x-message-ttl"] = queue.messageTtl;

            }

            if (queue.maxLength !== undefined) {

                args["x-max-length"] = queue.maxLength;

            }

            await channel.assertQueue(

                queue.name,

                {

                    durable: queue.durable,

                    arguments: args,

                }

            );

            console.log(` Queue créée : ${queue.name}`);

        }

        // ==========================
        // Bindings
        // ==========================

        for (const binding of BindingTopology.getAll()) {

            await channel.bindQueue(

                binding.queue,

                binding.exchange,

                binding.routingKey

            );

            console.log(

                ` ${binding.queue} ← ${binding.routingKey}`

            );

        }

        console.log(" RabbitMQ topology prête.");

    }

}

export default new TopologyManager();