import { Router, type Request, type Response } from "express";
import { createApiResponse, handleApiResponseError } from "@app/shared";
import { config } from "./config/config";
import { prisma } from "./lib/prisma.client";
import { ActionOtpService } from "./security/action-otp";
import { WorkspaceNotificationService } from "./notifications/notification.service";

/** Routes réservées aux autres services (secret partagé). */
const router = Router();

function internal(fn: (req: Request) => Promise<unknown>) {
    return async (req: Request, res: Response) => {
        if (!config.internal_service_secret || req.headers["x-service-secret"] !== config.internal_service_secret) {
            res.status(403).json(createApiResponse(false, null, "Accès refusé"));
            return;
        }
        try {
            res.json(createApiResponse(true, await fn(req), "OK"));
        } catch (error: any) {
            handleApiResponseError(error, res);
        }
    };
}

router.post("/internal/otp/send", internal(async (req) =>
    ActionOtpService.send(String(req.body?.account_id ?? ""), String(req.body?.purpose ?? ""), String(req.body?.action ?? ""))));

router.post("/internal/otp/verify", internal(async (req) =>
    ActionOtpService.verify(String(req.body?.account_id ?? ""), String(req.body?.purpose ?? ""), String(req.body?.code ?? ""))));

// consulté par le payment-service : un jeton émis par une clé révoquée ou supprimée doit être refusé
router.get("/internal/api-keys/:id/status", internal(async (req) => {
    const key = await prisma.apiKey.findUnique({
        where: { id: String(req.params.id) },
        select: { status: true, expires_at: true },
    });
    const active = key?.status === "ACTIVE" && (!key.expires_at || key.expires_at > new Date());
    return { active };
}));

// suppression d'une application : ses clés deviennent inutilisables mais restent consultables
router.post("/internal/api-keys/app/:application_id/revoke", internal(async (req) => {
    const { count } = await prisma.apiKey.updateMany({
        where: { application_id: String(req.params.application_id), status: "ACTIVE" },
        data: { status: "REVOKED", revoked_at: new Date() },
    });
    return { revoked: count };
}));

// noms des comptes et workspaces (dossiers KYC de la console d'administration)
router.post("/internal/lookup", internal(async (req) => {
    const uuid = (ids: unknown) => (Array.isArray(ids) ? ids.map(String) : []).filter((id) => /^[0-9a-f-]{36}$/i.test(id)).slice(0, 500);
    const [accounts, workspaces] = await Promise.all([
        prisma.clientAccount.findMany({ where: { id: { in: uuid(req.body?.account_ids) } }, select: { id: true, firstname: true, lastname: true, email: true } }),
        prisma.workspace.findMany({ where: { id: { in: uuid(req.body?.workspace_ids) } }, select: { id: true, name: true, code: true } }),
    ]);
    return {
        accounts: Object.fromEntries(accounts.map(({ id, ...rest }) => [id, rest])),
        workspaces: Object.fromEntries(workspaces.map(({ id, ...rest }) => [id, rest])),
    };
}));

router.post("/internal/notifications", internal(async (req) => WorkspaceNotificationService.publish(req.body ?? {})));

export default router;
