import express, { NextFunction } from "express";
import cors from "cors";
import dotenv from "dotenv";
import fs from "fs";
import { extractUser } from "@app/shared";
import { Request, Response } from "express";
import partnerRoutes from "./routes/partner.routes";
import kycPolicyRoutes from "./routes/kyc-policy.routes";
import { uploadsDir } from "./config/multer";
import { logger } from "@app/shared";
import { EventBus, EventFactory, ROUTING_KEYS } from "@lupetopay/event-bus";

dotenv.config();

if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
}

const app = express();

const eventBus = new EventBus()

// Le front envoie ses requêtes avec credentials (cookies) : le navigateur refuse
// alors un Access-Control-Allow-Origin "*". Le proxy du gateway relaie cet en-tête,
// il doit donc nommer explicitement l'origine du client, comme les autres services.
app.use(cors({
    origin: process.env.CLIENT_URL || "http://localhost:5173",
    credentials: true
}));
app.use(express.json());
app.use("/uploads", express.static(uploadsDir));

app.use(extractUser)

app.get("/health", async (req: Request, res: Response) => {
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
    const event = EventFactory.create(
        ROUTING_KEYS.AUTH.USER_CREATED,
        "partner-service",
        {
            message: "Hello Auth service, c'est un healthchekc"
        }
    )
    await eventBus.publish(event)
    res.status(200).json(healthData);
});
/*
|--------------------------------------------------------------------------
| Partner Routes
|--------------------------------------------------------------------------
*/

app.use(kycPolicyRoutes);
app.use(partnerRoutes);

const PORT = process.env.PORT || 3400;

app.listen(PORT, async () => {
    logger.info(`[INFO] Partner service started on port ${PORT}`, {
        uptime: process.uptime(),
        url: `http://localhost:${PORT}`
    });
    await eventBus.initialize()
    logger.info('Partner EventBus prêt', {
        uptime: process.uptime
    })
    // console.log(`[INFO] Partner service started on port ${PORT}`);
});