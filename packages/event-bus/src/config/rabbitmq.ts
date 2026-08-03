import amqp, {
    ChannelModel,
    ConfirmChannel,
} from "amqplib";
import dotenv from "dotenv";

import { EXCHANGES } from "../constants/exchanges.js";

dotenv.config();

class RabbitMQ {

    private connection: ChannelModel | null = null;

    private channel: ConfirmChannel | null = null;

    private reconnecting = false;

    private readonly reconnectDelay = 5000;

    async connect(): Promise<void> {

        if (this.isConnected()) {
            return;
        }

        try {

            const url =
                process.env.RABBITMQ_URL ??
                "amqp://admin:admin123@localhost:5672";

            this.connection = await amqp.connect(url);

            this.channel =
                await this.connection.createConfirmChannel();

            await this.channel.assertExchange(

                EXCHANGES.MAIN,

                "topic",

                {

                    durable: true,

                }

            );

            this.registerEvents();

            console.log("✅ RabbitMQ connecté.");

        } catch (error) {

            console.error("❌ Connexion RabbitMQ impossible :", error);

            await this.reconnect();

        }

    }

    private registerEvents(): void {

        if (!this.connection || !this.channel) {
            return;
        }

        // Connexion fermée
        this.connection.on("close", async () => {

            console.warn("⚠️ Connexion RabbitMQ fermée.");

            this.connection = null;
            this.channel = null;

            await this.reconnect();

        });

        // Erreur de connexion
        this.connection.on("error", (error) => {

            console.error("❌ RabbitMQ :", error);

        });

        // Message non routé (mandatory=true)
        this.channel.on("return", (msg) => {

            console.error("========== MESSAGE NON ROUTÉ ==========");

            console.error("Exchange :", msg.fields.exchange);

            console.error("Routing Key :", msg.fields.routingKey);

            console.error("Reply Code :", msg.fields.replyCode);

            console.error("Reply Text :", msg.fields.replyText);

            console.error("=======================================");

        });

    }

    private async reconnect(): Promise<void> {

        if (this.reconnecting) {
            return;
        }

        this.reconnecting = true;

        console.log(

            `🔄 Nouvelle tentative dans ${this.reconnectDelay / 1000}s...`

        );

        setTimeout(async () => {

            this.reconnecting = false;

            await this.connect();

        }, this.reconnectDelay);

    }

    async close(): Promise<void> {

        await this.channel?.close();

        await this.connection?.close();

        this.channel = null;

        this.connection = null;

        console.log("🛑 RabbitMQ déconnecté.");

    }

    isConnected(): boolean {

        return this.connection !== null &&
            this.channel !== null;

    }

    getConnection(): ChannelModel {

        if (!this.connection) {

            throw new Error("RabbitMQ non connecté.");

        }

        return this.connection;

    }

    getChannel(): ConfirmChannel {

        if (!this.channel) {

            throw new Error("RabbitMQ non connecté.");

        }

        return this.channel;

    }

}

export default new RabbitMQ();