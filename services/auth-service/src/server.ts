import express from "express";
import dotenv from "dotenv";
import cors from "cors";
import { Request, Response, RequestHandler } from "express";
import router from "./auth.router";
import { logger } from "./lib/helper";
import { errorMiddleware } from "./auth.middlewares";
import cookieParser from "cookie-parser";
import { extractUser } from "@app/shared";
import { config, eventBus } from "./config/config";
import { startPartnerCreatedConsumer } from "./events/consumers";
import { startEventJournalConsumer } from "./admin-management/event-journal";


dotenv.config();

const app = express();

app.use(cookieParser() as unknown as RequestHandler);
app.use(express.json());
app.use(cors({
    origin: config.client_url,
    credentials: true
}));
app.use(extractUser)

// log des requêtes entrantes
app.use((req, _res, next) => {
    logger.info(`Incoming request`, {
        method: req.method,
        url: req.url
    });
    next();
});

app.get("/health", (req: Request, res: Response) => {
    const start = Date.now();

    logger.info("Health check requested", {
        ip: req.ip,
        userAgent: req.headers["user-agent"],
        path: req.path,
        method: req.method,
    });

    const healthData = {
        status: "ok",
        uptime: process.uptime(),
        timestamp: new Date().toISOString(),
        memoryUsage: process.memoryUsage(),
        environment: process.env.NODE_ENV || "development",
        pid: process.pid,
    };

    const duration = Date.now() - start;

    logger.info("Health check completed", {
        duration: `${duration}ms`,
        status: healthData.status,
        uptime: healthData.uptime,
    });

    res.status(200).json(healthData);
});

app.use(router);

// 404 handler (routes inexistantes, ressouces introuvables)
app.use((req: Request, res: Response) => {
    logger.warn(`Resource not found: ${req.method} ${req.url}`)
    res.status(404).json({
        message: 'url not found'
    })
})

// middleware global d'erreur
app.use(errorMiddleware);

app.listen(3300, async () => {
    logger.info("Auth service started on port 3300");
    await eventBus.initialize()
    await startPartnerCreatedConsumer()
    // journal des événements de la plateforme (console d'administration)
    await startEventJournalConsumer()
});

export default app;