import express from "express";
import cors from "cors";
import helmet from "helmet";
import compression from "compression";

import notificationRoutes from "./routes/notification.routes";
import internalRoutes from "./routes/internal.routes";
import workspaceNotificationRoutes from "./workspace-notifications/client.routes";

import { errorMiddleware } from "./middlewares/error.middleware";
import { notFoundMiddleware } from "./middlewares/notFound.middleware";

const app = express();

app.use(helmet());
app.use(cors());
app.use(compression());

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use("/api/v1/notifications", notificationRoutes);
app.use("/internal", internalRoutes);
// notifications du tableau de bord marchand (la gateway ajoute /api/v1/notification devant)
app.use("/client", workspaceNotificationRoutes);

app.get("/health", (_req, res) => {
    res.status(200).json({
        service: "notification-service",
        status: "UP",
        timestamp: new Date().toISOString(),
    });
});

app.use(notFoundMiddleware);
app.use(errorMiddleware);

export default app;