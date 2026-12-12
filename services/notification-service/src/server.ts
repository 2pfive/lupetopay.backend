import { prisma } from "./database/prisma";
import app from "./app";
import { env, logger } from "./config";
import { EmailService } from "./services/email.service";
import { NotificationConsumer } from "./events/notification.consumer";
import { EventBus } from "@lupetopay/event-bus";
import { WebhookService } from "./webhooks/webhook.service";
import dotenv from "dotenv";


dotenv.config();


const emailService = new EmailService();

async function start() {
    try {
        // Vérifie la connexion SMTP
        await emailService.verify();

        try {
            await prisma.$queryRaw`SELECT 1`;
            logger.info("✅ PostgreSQL connecté.");
        } catch (error) {
            logger.error(error, "❌ Impossible de se connecter à PostgreSQL.");
        }

        logger.info("✅ Connexion SMTP établie.");

        // Initialise le bus d'événements et le consumer
        const eventBus = new EventBus();
        const notificationConsumer = new NotificationConsumer();

        try {
            await eventBus.initialize();
            await notificationConsumer.start(eventBus);
            logger.info("✅ Consumer d'événements RabbitMQ démarré.");
        } catch (error) {
            logger.error(
                error,
                "❌ Impossible de démarrer le consumer RabbitMQ.",
            );
        }

        // Envoie un email de test
        await emailService.send(
            "koumouisaac4@gmail.com",
            " Test LupetoPay Notification Service",
            `
                <h2>Bienvenue sur LupetoPay</h2>

                <p>Félicitations </p>

                <p>Votre microservice Notification fonctionne correctement.</p>

                <p>Le serveur est capable d'envoyer des emails.</p>
            `,
        );

        logger.info(" Email de test envoyé.");

        // envois de webhooks à faire ou à réessayer
        setInterval(() => {
            WebhookService.processDue().catch((error) => logger.error(error, "Traitement des webhooks en échec"));
        }, 30_000).unref();

        app.listen(env.PORT, () => {
            logger.info(
                ` Notification Service running on http://localhost:${env.PORT}`,
            );
        });
    } catch (error) {
        if (error instanceof Error) {
            logger.error(`Erreur lors du démarrage : ${error.message}`);
        } else {
            logger.error(`Erreur lors du démarrage : ${String(error)}`);
        }

        process.exit(1);
    }
}

start();