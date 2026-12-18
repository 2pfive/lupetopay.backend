import { Router, type Request, type Response } from "express";
import { AppError, createApiResponse, handleApiResponseError } from "@app/shared";
import { WorkspaceNotificationService } from "./notification.service";

const router = Router();

/** Routes réservées au compte marchand connecté (identité transmise par le gateway). */
function client(fn: (req: Request, accountId: string) => Promise<unknown>) {
    return async (req: Request, res: Response) => {
        try {
            const user = req.user as { account_id?: string; account_type?: string } | undefined;
            if (!user?.account_id || user.account_type !== "client") throw new AppError("Non authentifié", 401);
            res.json(createApiResponse(true, await fn(req, user.account_id), "OK"));
        } catch (error: any) {
            handleApiResponseError(error, res);
        }
    };
}

router.get("/client/notifications", client(async (req, id) =>
    WorkspaceNotificationService.list(id, Math.max(1, Number(req.query.page) || 1))));

router.patch("/client/notifications/read-all", client(async (_req, id) => WorkspaceNotificationService.markRead(id)));

router.patch("/client/notifications/:notification_id/read", client(async (req, id) =>
    WorkspaceNotificationService.markRead(id, String(req.params.notification_id))));

router.delete("/client/notifications/:notification_id", client(async (req, id) =>
    WorkspaceNotificationService.deleteOne(id, String(req.params.notification_id))));

router.get("/client/notification-settings", client(async (_req, id) => WorkspaceNotificationService.getSettings(id)));

router.put("/client/notification-settings", client(async (req, id) =>
    WorkspaceNotificationService.updateSetting(id, String(req.body?.category ?? ""), req.body?.shared === true)));

export default router;
