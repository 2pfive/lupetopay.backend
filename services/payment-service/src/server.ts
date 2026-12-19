import express, { type Request, type Response } from "express";
import { logger } from "@app/shared";
import { config, eventBus } from "./config/config";
import router from "./routes";
import { errorMiddleware } from "./middlewares/error";
import { startOperatorCollectionConsumer } from "./payments/payment.consumer";
import { startPaymentJobs } from "./payments/payment.jobs";

const app = express();

// API serveur-à-serveur appelée par les backends marchands : pas de CORS.
app.use(express.json({ limit: "32kb" }));

app.use((req, _res, next) => {
    logger.info("Incoming request", { method: req.method, url: req.url });
    next();
});

app.get("/health", (_req: Request, res: Response) => {
    res.status(200).json({ status: "ok", uptime: process.uptime(), timestamp: new Date().toISOString() });
});

app.use(router);

app.use((req: Request, res: Response) => {
    res.status(404).json({ success: false, message: `Route introuvable : ${req.method} ${req.url}` });
});

app.use(errorMiddleware);

app.listen(config.server_port, async () => {
    logger.info(`Payment service started on port ${config.server_port}`);
    await eventBus.initialize();
    await startOperatorCollectionConsumer();
    startPaymentJobs();
});

export default app;
