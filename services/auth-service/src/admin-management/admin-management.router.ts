import { Router, type NextFunction, type Request, type RequestHandler, type Response } from "express";
import { createApiResponse } from "@app/shared";
import { handleApiResponseError } from "../lib/helper";
import { AdminManagementService, assertPermission, assertSuperAdmin } from "./admin-management.service";
import { SECURITY_ACTIONS, recordSecurityEvent } from "./security-log";
import { listEventLogs } from "./event-journal";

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

// ----- journal des événements du bus -----

router.get("/admin/event-logs", handle(async (req, res) => {
    assertPermission(req.user, "security_log:read");
    res.json(createApiResponse(true, await listEventLogs(req.query as Record<string, unknown>), "Journal des événements"));
}));

export default router;
