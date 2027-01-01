import { Router, type Request, type Response } from "express";
import { createApiResponse, handleApiResponseError } from "@app/shared";
import { config } from "./config/config";
import { prisma } from "./lib/prisma.client";

/** Routes réservées aux autres services (secret partagé). */
const router = Router();

// noms des applications (transactions de la console d'administration)
router.post("/internal/lookup", async (req: Request, res: Response) => {
    if (!config.internal_service_secret || req.headers["x-service-secret"] !== config.internal_service_secret) {
        res.status(403).json(createApiResponse(false, null, "Accès refusé"));
        return;
    }
    try {
        const ids = (Array.isArray(req.body?.application_ids) ? req.body.application_ids.map(String) : [])
            .filter((id: string) => /^[0-9a-f-]{36}$/i.test(id)).slice(0, 500);
        const applications = await prisma.merchantApplications.findMany({
            where: { id: { in: ids } },
            select: { id: true, name: true, code: true },
        });
        res.json(createApiResponse(true, {
            applications: Object.fromEntries(applications.map(({ id, ...rest }) => [id, rest])),
        }, "OK"));
    } catch (error: any) {
        handleApiResponseError(error, res);
    }
});

export default router;
