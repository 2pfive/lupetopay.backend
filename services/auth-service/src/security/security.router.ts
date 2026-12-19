import { Router, type NextFunction, type Request, type RequestHandler, type Response } from "express";
import { AppError, createApiResponse } from "@app/shared";
import { handleApiResponseError } from "../lib/helper";
import { SecurityService } from "./security.service";
import { SECURITY_ACTIONS, recordSecurityEvent } from "../admin-management/security-log";

/**
 * Sécurité du compte client : double authentification (TOTP), sessions, rôles du workspace.
 * Exposé via le gateway sous /api/v1/auth/client/{security,2fa,sessions,roles,workspace/:id/member/:id/role}.
 */
const router = Router();

function handle(fn: (req: Request, res: Response, accountId: string) => Promise<unknown>): RequestHandler {
    return (req: Request, res: Response, _next: NextFunction) => {
        const user = req.user;
        if (!user) return handleApiResponseError(new AppError("Non authentifié", 401), res);
        if (user.account_type !== "client") return handleApiResponseError(new AppError("Réservé aux comptes marchands", 403), res);
        fn(req, res, user.account_id).catch((error) => handleApiResponseError(error, res));
    };
}

const refreshCookie = (req: Request): string | undefined => req.cookies?.REFRESH_TOKEN;
const text = (value: unknown) => (typeof value === "string" ? value : "");

router.get("/client/security", handle(async (req, res, id) => {
    res.json(createApiResponse(true, await SecurityService.getOverview(id, refreshCookie(req)), "Sécurité du compte"));
}));

router.post("/client/2fa/setup", handle(async (_req, res, id) => {
    res.json(createApiResponse(true, await SecurityService.startSetup(id), "Secret généré"));
}));

router.post("/client/2fa/enable", handle(async (req, res, id) => {
    const result = await SecurityService.enable(id, text(req.body?.code));
    await recordSecurityEvent(req, { action: SECURITY_ACTIONS.TWO_FACTOR_ENABLED });
    res.json(createApiResponse(true, result, "Double authentification activée"));
}));

router.post("/client/2fa/disable", handle(async (req, res, id) => {
    const result = await SecurityService.disable(id, text(req.body?.password), text(req.body?.code));
    await recordSecurityEvent(req, { action: SECURITY_ACTIONS.TWO_FACTOR_DISABLED });
    res.json(createApiResponse(true, result, "Double authentification désactivée"));
}));

router.post("/client/2fa/recovery-codes", handle(async (req, res, id) => {
    const result = await SecurityService.regenerateRecoveryCodes(id, text(req.body?.password), text(req.body?.code));
    res.json(createApiResponse(true, result, "Nouveaux codes de secours générés"));
}));

router.delete("/client/sessions/others", handle(async (req, res, id) => {
    const result = await SecurityService.revokeOtherSessions(id, refreshCookie(req));
    await recordSecurityEvent(req, { action: SECURITY_ACTIONS.SESSION_REVOKED, details: { scope: "others", revoked: result.revoked } });
    res.json(createApiResponse(true, result, "Autres sessions fermées"));
}));

router.delete("/client/sessions/:session_id", handle(async (req, res, id) => {
    const result = await SecurityService.revokeSession(id, String(req.params.session_id));
    await recordSecurityEvent(req, { action: SECURITY_ACTIONS.SESSION_REVOKED, details: { scope: "one" } });
    res.json(createApiResponse(true, result, "Session fermée"));
}));

router.get("/client/roles", handle(async (_req, res) => {
    res.json(createApiResponse(true, await SecurityService.listRoles(), "Rôles"));
}));

router.patch("/client/workspace/:workspace_id/member/:account_id/role", handle(async (req, res, id) => {
    const result = await SecurityService.changeMemberRole(
        String(req.params.workspace_id), String(req.params.account_id), text(req.body?.role), id);
    await recordSecurityEvent(req, { action: SECURITY_ACTIONS.MEMBER_ROLE_CHANGED, details: { target_id: result.account_id, before: result.before, after: result.after } });
    res.json(createApiResponse(true, result, "Rôle mis à jour"));
}));

// ----- journal d'activité du workspace (connexions, invitations, membres…) -----

router.get("/client/workspace/:workspace_id/security-logs", handle(async (req, res, id) => {
    const result = await SecurityService.listWorkspaceLogs(String(req.params.workspace_id), id, req.query as Record<string, unknown>);
    res.json(createApiResponse(true, result, "Journal d'activité du workspace"));
}));

export default router;
