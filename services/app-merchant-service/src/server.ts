import express from "express";
import dotenv from "dotenv";
import cors from "cors";
import { Response, Request, RequestHandler } from "express";
import { errorMiddleware } from "./app.middlewares";
import cookieParser from "cookie-parser";
import { logger, extractUser } from "@app/shared";

import { config } from "./config/config";
import router from "./app.router";

dotenv.config();

const app = express();

app.use(cookieParser() as unknown as RequestHandler);
app.use(express.json());
app.use(cors({
    origin: config.client_url,
    credentials: true,
}));
app.use(extractUser);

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

// middleware global d'erreur
app.use(errorMiddleware);

app.listen(config.server_port, () => {
    logger.info(`App-merchant service started on port ${config.server_port}`);
});

export default app;
