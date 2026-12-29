import { Router, type NextFunction, type Request, type Response } from "express";
import { HttpError } from "./http-error";
import { WorkspaceNotificationService } from "./workspace-notification.service";

/**
 * Routes du compte marchand connecté. L'identité est celle que la gateway a vérifiée et transmise
 * dans `x-user-data` (jeton de session : compte et workspace actif).
 */
const router = Router();

interface Session { accountId: string; workspaceId: string | null }

function session(req: Request): Session {
    try {
        const user = JSON.parse(String(req.headers["x-user-data"] ?? "")) as { account_id?: string; account_type?: string; workspace_id?: string | null };
        if (user.account_id && user.account_type === "client") {
            return { accountId: user.account_id, workspaceId: user.workspace_id ?? null };
        }
    } catch { /* en-tête absent ou illisible */ }
    throw new HttpError("Non authentifié", 401);
}

function handle(fn: (req: Request, session: Session) => Promise<unknown>) {
    return async (req: Request, res: Response, next: NextFunction) => {
        try {
            res.json({ success: true, data: await fn(req, session(req)), message: "OK" });
        } catch (error) {
            next(error);
        }
    };
}

function workspaceOf({ workspaceId }: Session): string {
    if (!workspaceId) throw new HttpError("Aucun workspace", 404);
    return workspaceId;
}

router.get("/notifications", handle(async (req, s) =>
    WorkspaceNotificationService.list(workspaceOf(s), s.accountId, Math.max(1, Number(req.query.page) || 1))));

router.patch("/notifications/read-all", handle(async (_req, s) => WorkspaceNotificationService.markRead(s.accountId)));

router.patch("/notifications/:notification_id/read", handle(async (req, s) =>
    WorkspaceNotificationService.markRead(s.accountId, String(req.params.notification_id))));

router.delete("/notifications/:notification_id", handle(async (req, s) =>
    WorkspaceNotificationService.deleteOne(s.accountId, String(req.params.notification_id))));

router.get("/notification-settings", handle(async (_req, s) =>
    WorkspaceNotificationService.getSettings(workspaceOf(s), s.accountId)));

router.put("/notification-settings", handle(async (req, s) =>
    WorkspaceNotificationService.updateSetting(workspaceOf(s), s.accountId, String(req.body?.category ?? ""), req.body?.shared === true)));

export default router;
