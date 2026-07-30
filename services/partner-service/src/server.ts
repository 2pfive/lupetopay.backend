import express, { NextFunction } from "express";
import cors from "cors";
import dotenv from "dotenv";
import fs from "fs";
import { extractUser } from "@app/shared";
import { Request, Response } from "express";
import partnerRoutes from "./routes/partner.routes";
import { uploadsDir } from "./config/multer";
import { logger } from "@app/shared";

dotenv.config();

if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
}

const app = express();

app.use(cors());
app.use(express.json());
app.use("/uploads", express.static(uploadsDir));

app.use(extractUser)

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
/*
|--------------------------------------------------------------------------
| Partner Routes
|--------------------------------------------------------------------------
*/

app.use(partnerRoutes);

const PORT = process.env.PORT || 3400;

app.listen(PORT, () => {
    logger.info(`[INFO] Partner service started on port ${PORT}`, {
        uptime: process.uptime(),
        url: `http://localhost:${PORT}`
    });
    // console.log(`[INFO] Partner service started on port ${PORT}`);
});