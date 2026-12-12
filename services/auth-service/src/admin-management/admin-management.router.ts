import { Router, type NextFunction, type Request, type RequestHandler, type Response } from "express";
import { createApiResponse } from "@app/shared";
import { handleApiResponseError } from "../lib/helper";
import { AdminManagementService, assertPermission, assertSuperAdmin } from "./admin-management.service";
import { SECURITY_ACTIONS, recordSecurityEvent } from "./security-log";
import { listEventLogs } from "./event-journal";
import { ClientManagementService, listClientActivityLogs } from "./client-management.service";
import { SecurityService } from "../security/security.service";
import { config } from "../config/config";

/**
 * Gestion des administrateurs, des rôles et journal de sécurité.
 * Exposé via le gateway sous /api/v1/auth/admin/{accounts,roles,permissions,security-logs},
 * protégé par requireAuth + requireAdmin ; les permissions fines sont vérifiées ici.
 */
const router = Router();

/** Enveloppe commune : erreurs -> réponse API standard. */
function handle(fn: (req: Request, res: Response) => Promise<unknown>): RequestHandler {
    return (req: Request, res: Response, _next: NextFunction) => {
        fn(req, res).catch((error) => handleApiResponseError(error, res));
    };
}

// ----- administrateurs -----

router.get("/admin/accounts", handle(async (req, res) => {
    assertPermission(req.user, "admin:read");
    res.json(createApiResponse(true, await AdminManagementService.listAdmins(), "Administrateurs"));
}));

router.post("/admin/accounts", handle(async (req, res) => {
    assertPermission(req.user, "admin:create");
    const { firstname, lastname, email, telephone, password, role } = req.body ?? {};
    const result = await AdminManagementService.createAdmin(req.user, { firstname, lastname, email, telephone, password, role });
    await recordSecurityEvent(req, {
        action: SECURITY_ACTIONS.ADMIN_CREATED,
        details: { target_id: result.admin.id, target_email: result.admin.email, role: result.admin.roles[0]?.name, temporary_password: !!result.temporary_password },
    });
    res.status(201).json(createApiResponse(true, result, "Administrateur créé"));
}));

router.patch("/admin/accounts/:id/status", handle(async (req, res) => {
    assertPermission(req.user, "admin:update");
    const { before, admin } = await AdminManagementService.updateStatus(req.user, String(req.params.id), req.body?.status);
    await recordSecurityEvent(req, {
        action: SECURITY_ACTIONS.ADMIN_STATUS_CHANGED,
        details: { target_id: admin.id, target_email: admin.email, before, after: admin.status },
    });
    res.json(createApiResponse(true, admin, "Statut mis à jour"));
}));

router.patch("/admin/accounts/:id/role", handle(async (req, res) => {
    assertPermission(req.user, "admin:update");
    const { before, admin } = await AdminManagementService.assignAdminRole(req.user, String(req.params.id), req.body?.role);
    await recordSecurityEvent(req, {
        action: SECURITY_ACTIONS.ADMIN_ROLE_CHANGED,
        details: { target_id: admin.id, target_email: admin.email, before, after: admin.roles.map((r) => r.name) },
    });
    res.json(createApiResponse(true, admin, "Rôle mis à jour"));
}));

// ----- rôles et permissions (modification réservée aux super administrateurs) -----

router.get("/admin/permissions", handle(async (req, res) => {
    assertPermission(req.user, "admin:read");
    res.json(createApiResponse(true, await AdminManagementService.listPermissions(), "Permissions"));
}));

router.get("/admin/roles", handle(async (req, res) => {
    assertPermission(req.user, "admin:read");
    res.json(createApiResponse(true, await AdminManagementService.listRoles(), "Rôles"));
}));

router.post("/admin/roles", handle(async (req, res) => {
    assertSuperAdmin(req.user);
    const { name, description, permissions } = req.body ?? {};
    const role = await AdminManagementService.createRole(name, description, permissions);
    await recordSecurityEvent(req, { action: SECURITY_ACTIONS.ROLE_CREATED, details: { role: role.name, permissions: role.permissions } });
    res.status(201).json(createApiResponse(true, role, "Rôle créé"));
}));

router.put("/admin/roles/:id", handle(async (req, res) => {
    assertSuperAdmin(req.user);
    const { description, permissions } = req.body ?? {};
    const result = await AdminManagementService.updateRoleDefinition(String(req.params.id), description, permissions);
    await recordSecurityEvent(req, { action: SECURITY_ACTIONS.ROLE_UPDATED, details: { role: result.name, before: result.before, after: result.after } });
    res.json(createApiResponse(true, result, "Rôle mis à jour"));
}));

router.delete("/admin/roles/:id", handle(async (req, res) => {
    assertSuperAdmin(req.user);
    const role = await AdminManagementService.deleteRole(String(req.params.id));
    await recordSecurityEvent(req, { action: SECURITY_ACTIONS.ROLE_DELETED, details: { role: role.name } });
    res.json(createApiResponse(true, role, "Rôle supprimé"));
}));

// ----- journal de sécurité -----

router.get("/admin/security-logs", handle(async (req, res) => {
    assertPermission(req.user, "security_log:read");
    res.json(createApiResponse(true, await AdminManagementService.listSecurityLogs(req.query as Record<string, unknown>), "Journal de sécurité"));
}));

// ----- journal d'activité des comptes marchands (distinct du journal des administrateurs) -----

router.get("/admin/client-logs", handle(async (req, res) => {
    assertPermission(req.user, "security_log:read");
    res.json(createApiResponse(true, await listClientActivityLogs(req.query as Record<string, unknown>), "Journal des comptes marchands"));
}));

// ----- journal des événements du bus -----

router.get("/admin/event-logs", handle(async (req, res) => {
    assertPermission(req.user, "security_log:read");
    res.json(createApiResponse(true, await listEventLogs(req.query as Record<string, unknown>), "Journal des événements"));
}));

// ----- comptes marchands (clients) -----

router.get("/admin/clients", handle(async (req, res) => {
    assertPermission(req.user, "client:read");
    res.json(createApiResponse(true, await ClientManagementService.listClients(req.query as Record<string, unknown>), "Comptes utilisateurs"));
}));

router.get("/admin/clients/:id", handle(async (req, res) => {
    assertPermission(req.user, "client:read");
    res.json(createApiResponse(true, await ClientManagementService.getClient(String(req.params.id)), "Compte utilisateur"));
}));

router.patch("/admin/clients/:id/status", handle(async (req, res) => {
    assertPermission(req.user, "client:update");
    const result = await ClientManagementService.setClientStatus(String(req.params.id), req.body?.status, req.body?.reason);
    await recordSecurityEvent(req, {
        action: SECURITY_ACTIONS.CLIENT_STATUS_CHANGED,
        details: { target_id: result.account.id, target_email: result.account.email, before: result.before, after: result.account.status, reason: result.reason },
    });
    res.json(createApiResponse(true, result.account, "Statut du compte mis à jour"));
}));

// ----- statut des workspaces -----

router.patch("/admin/workspace/:id/status", handle(async (req, res) => {
    assertPermission(req.user, "workspace:update");
    const result = await ClientManagementService.setWorkspaceStatus(String(req.params.id), req.body?.status, req.body?.reason);
    await recordSecurityEvent(req, {
        action: SECURITY_ACTIONS.WORKSPACE_STATUS_CHANGED,
        details: { workspace_id: result.workspace.id, workspace_name: result.workspace.name, before: result.before, after: result.workspace.status, reason: result.workspace.status_reason },
    });
    res.json(createApiResponse(true, result.workspace, "Statut du workspace mis à jour"));
}));

// ----- sessions de l'administrateur connecté (paramètres de la console) -----

router.get("/admin/sessions", handle(async (req, res) => {
    res.json(createApiResponse(true, await SecurityService.listSessions(req.user!.account_id, req.cookies?.REFRESH_TOKEN, "admin"), "Sessions"));
}));

router.delete("/admin/sessions/others", handle(async (req, res) => {
    const result = await SecurityService.revokeOtherSessions(req.user!.account_id, req.cookies?.REFRESH_TOKEN, "admin");
    await recordSecurityEvent(req, { action: SECURITY_ACTIONS.SESSION_REVOKED, details: { scope: "others", revoked: result.revoked } });
    res.json(createApiResponse(true, result, "Autres sessions fermées"));
}));

router.delete("/admin/sessions/:session_id", handle(async (req, res) => {
    const result = await SecurityService.revokeSession(req.user!.account_id, String(req.params.session_id), "admin");
    await recordSecurityEvent(req, { action: SECURITY_ACTIONS.SESSION_REVOKED, details: { scope: "one" } });
    res.json(createApiResponse(true, result, "Session fermée"));
}));

// ----- double authentification de l'administrateur connecté -----

const text = (value: unknown) => (typeof value === "string" ? value : "");

router.get("/admin/2fa", handle(async (req, res) => {
    res.json(createApiResponse(true, await SecurityService.twoFactorStatus(req.user!.account_id, "admin"), "Double authentification"));
}));

router.post("/admin/2fa/setup", handle(async (req, res) => {
    res.json(createApiResponse(true, await SecurityService.startSetup(req.user!.account_id, "admin"), "Secret généré"));
}));

router.post("/admin/2fa/enable", handle(async (req, res) => {
    const result = await SecurityService.enable(req.user!.account_id, text(req.body?.code), "admin");
    await recordSecurityEvent(req, { action: SECURITY_ACTIONS.TWO_FACTOR_ENABLED });
    res.json(createApiResponse(true, result, "Double authentification activée"));
}));

router.post("/admin/2fa/disable", handle(async (req, res) => {
    const result = await SecurityService.disable(req.user!.account_id, text(req.body?.password), text(req.body?.code), "admin");
    await recordSecurityEvent(req, { action: SECURITY_ACTIONS.TWO_FACTOR_DISABLED });
    res.json(createApiResponse(true, result, "Double authentification désactivée"));
}));

router.post("/admin/2fa/recovery-codes", handle(async (req, res) => {
    const result = await SecurityService.regenerateRecoveryCodes(req.user!.account_id, text(req.body?.password), text(req.body?.code), "admin");
    res.json(createApiResponse(true, result, "Nouveaux codes de secours générés"));
}));

// ----- interne : statut d'un workspace (payment-service) -----

router.get("/internal/workspaces/:id/status", handle(async (req, res) => {
    if (!config.internal_service_secret || req.headers["x-service-secret"] !== config.internal_service_secret) {
        res.status(403).json(createApiResponse(false, null, "Accès refusé"));
        return;
    }
    res.json(createApiResponse(true, await ClientManagementService.workspaceStatus(String(req.params.id)), "Statut du workspace"));
}));

export default router;
