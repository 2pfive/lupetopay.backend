import amqp, { Channel, ChannelModel } from "amqplib";
import dotenv from "dotenv";

import { EXCHANGES } from "../constants/exchanges.js";

dotenv.config();

class RabbitMQ {
    private connection: ChannelModel | null = null;
    private channel: Channel | null = null;

    async connect(): Promise<void> {
        if (this.connection && this.channel) {
            return;
        }

        try {
            const url =
                process.env.RABBITMQ_URL ??
                "amqp://admin:admin123@localhost:5672";

            const connection = await amqp.connect(url);

            const channel = await connection.createChannel();

            await channel.assertExchange(
                EXCHANGES.MAIN,
                "topic",
                { durable: true }
            );

            this.connection = connection;
            this.channel = channel;

            console.log(" RabbitMQ connecté");

            connection.on("close", () => {
                console.warn("RabbitMQ fermé.");

                this.connection = null;
                this.channel = null;

                setTimeout(() => this.connect(), 5000);
            });

            connection.on("error", (error) => {
                console.error("Erreur RabbitMQ :", error);
            });

        } catch (error) {
            console.error("Connexion RabbitMQ impossible :", error);

            setTimeout(() => this.connect(), 5000);
        }
    }

    getChannel(): Channel {
        if (!this.channel) {
            throw new Error("RabbitMQ non connecté.");
        }

        return this.channel;
    }
}

export default new RabbitMQ();