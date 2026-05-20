import express from "express";
import dotenv from "dotenv";
import cors from "cors";
import { Request, Response, RequestHandler } from "express";
import { prisma } from "./lib/prisma.client";
import router from "./auth.router";
import { logger } from "./lib/helper";
import { errorMiddleware } from "./auth.middlewares";
import cookieParser from "cookie-parser";
import { extractUser } from "@app/shared";

dotenv.config();

const app = express();

app.use(cookieParser() as unknown as RequestHandler);
app.use(express.json());
app.use(cors());
app.use(extractUser)

// log des requêtes entrantes
app.use((req, _res, next) => {
    logger.info(`Incoming request`, {
        method: req.method,
        url: req.url
    });
    next();
});

app.use(router);

// route test
app.get('/roles', async (_req: Request, res: Response) => {
    try {
        const response = await prisma.adminRolePermission.findMany({
            where: {
                admin_role: {
                    name: "admin"
                }
            },
            select: {
                admin_permission: {
                    select: {
                        code: true,
                        description: true
                    }
                },
                admin_role: {
                    select: {
                        name: true,
                    }
                }
            }
        })
        const formatted = response.map((p: any) => {
            return {
                code: p.admin_permission.code,
                description: p.admin_permission.description
            }
        })
        logger.info("Roles fetched successfully");

        res.json(formatted);

    } catch (error) {
        logger.error("Error fetching roles", error);
        res.status(500).json({ message: "Error fetching roles" });
    }
});

// middleware global d'erreur
app.use(errorMiddleware);

app.listen(3300, () => {
    logger.info("Auth service started on port 3300");
});

export default app;