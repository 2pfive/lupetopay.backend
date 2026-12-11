import express, { type Request, type Response } from "express";
import { logger } from "@app/shared";
import { config, eventBus } from "./config/config";
import router from "./routes";
import { errorMiddleware } from "./middlewares";
import { startReconciliationJob } from "./collections/reconciliation.job";

const app = express();

// Pas de CORS : ce service n'est appelé que par d'autres services et par l'opérateur.
// Le corps brut est conservé : la signature des webhooks YabetooPay se calcule dessus.
app.use(express.json({
    verify: (req, _res, buf) => { (req as express.Request & { rawBody?: Buffer }).rawBody = buf; },
}));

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
    logger.info(`Operator service started on port ${config.server_port}`);
    await eventBus.initialize();
    startReconciliationJob();
});

export default app;
