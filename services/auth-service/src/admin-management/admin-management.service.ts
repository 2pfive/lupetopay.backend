import { AppError, type AuthUser } from "@app/shared";
import { prisma } from "../lib/prisma.client";
import { AuthService } from "../auth.services";
import { emailAdminStatusChanged, emailAdminCreated } from "./admin-emails";
import type { CreateUserDTO } from "../types";
import type { Prisma } from "../generated/prisma/client";

export const SUPER_ADMIN_ROLE = "super_admin";
const ADMIN_STATUSES = ["ACTIVE", "SUSPENDED", "INACTIVE"];
const ROLE_NAME_PATTERN = /^[a-z][a-z0-9_]{2,39}$/;

// =====================================================
// AUTORISATIONS
// =====================================================

export function isSuperAdmin(user?: AuthUser) {
    return Boolean(user?.roles?.includes(SUPER_ADMIN_ROLE));
}

/** super_admin a tous les droits ; sinon la permission doit figurer dans le token. */
export function assertPermission(user: AuthUser | undefined, code: string) {
    if (!user || user.account_type !== "admin") throw new AppError("Accès réservé aux administrateurs", 403, "FORBIDDEN");
    if (isSuperAdmin(user)) return;
    if (!user.permissions?.some((p) => p.code === code)) {
        throw new AppError("Vous n'êtes pas autorisé à effectuer cette opération", 403, "FORBIDDEN");
    }
}

export function assertSuperAdmin(user?: AuthUser) {
    if (!isSuperAdmin(user)) throw new AppError("Action réservée aux super administrateurs", 403, "FORBIDDEN");
}

// =====================================================
// ADMINISTRATEURS
// =====================================================

const adminSelect = {
    id: true, email: true, firstname: true, lastname: true, telephone: true, status: true,
    is_temporary_password: true, created_at: true, updated_at: true,
    roles: { select: { admin_role: { select: { id: true, name: true } } } },
} satisfies Prisma.AdminAccountSelect;

type AdminRow = Prisma.AdminAccountGetPayload<{ select: typeof adminSelect }>;

function toAdminView(admin: AdminRow) {
    const { roles, ...rest } = admin;
    return { ...rest, roles: roles.map((r) => r.admin_role) };
}

export class AdminManagementService {

    static async listAdmins() {
        const admins = await prisma.adminAccount.findMany({ select: adminSelect, orderBy: { created_at: "asc" } });
        return admins.map(toAdminView);
    }

    /**
     * Création d'un administrateur. Sans mot de passe fourni, un mot de passe
     * temporaire est généré, renvoyé une seule fois, et devra être changé à la
     * première connexion.
     */
    static async createAdmin(actor: AuthUser | undefined, dto: CreateUserDTO & { role?: string }) {
        const roleName = dto.role?.trim() || "admin";
        const role = await prisma.adminRole.findUnique({ where: { name: roleName } });
        if (!role) throw new AppError(`Rôle inconnu : ${roleName}`, 400, "UNKNOWN_ROLE");
        if (role.name === SUPER_ADMIN_ROLE) assertSuperAdmin(actor);

        const created = await AuthService.createAdmin({
            ...dto,
            email: dto.email?.trim().toLowerCase(),
            role: role.name as CreateUserDTO["role"],
        });
        const admin = await prisma.adminAccount.findUniqueOrThrow({ where: { id: created.id }, select: adminSelect });
        const email_sent = await emailAdminCreated(admin, role.name, !!created.temporaryPassword, actor?.account_id);
        return { admin: toAdminView(admin), temporary_password: created.temporaryPassword ?? null, email_sent };
    }

    static async updateStatus(actor: AuthUser | undefined, adminId: string, status: string) {
        if (!ADMIN_STATUSES.includes(status)) throw new AppError("status doit être ACTIVE, SUSPENDED ou INACTIVE", 400, "VALIDATION_ERROR");
        if (actor?.account_id === adminId) throw new AppError("Vous ne pouvez pas modifier votre propre statut", 409, "SELF_UPDATE");

        const target = await prisma.adminAccount.findUnique({ where: { id: adminId }, select: adminSelect });
        if (!target) throw new AppError("Administrateur introuvable", 404, "NOT_FOUND");
        if (target.roles.some((r) => r.admin_role.name === SUPER_ADMIN_ROLE)) assertSuperAdmin(actor);

        if (status !== "ACTIVE") await AdminManagementService.assertNotLastActiveSuperAdmin(target);

        const updated = await prisma.adminAccount.update({ where: { id: adminId }, data: { status }, select: adminSelect });

        // Compte suspendu : ses sessions ne peuvent plus être renouvelées
        // (seul le token d'accès en cours, 15 min max, reste valable).
        if (status !== "ACTIVE") {
            await prisma.refreshToken.updateMany({
                where: { account_id: adminId, account_type: "admin", revoked_at: null },
                data: { revoked_at: new Date() },
            });
        }
        await emailAdminStatusChanged(updated, target.status, updated.status);
        return { before: target.status, admin: toAdminView(updated) };
    }

    /** Un administrateur porte un seul rôle : le nouveau remplace l'ancien. */
    static async assignAdminRole(actor: AuthUser | undefined, adminId: string, roleName: string) {
        if (actor?.account_id === adminId) throw new AppError("Vous ne pouvez pas modifier votre propre rôle", 409, "SELF_UPDATE");

        const [target, role] = await Promise.all([
            prisma.adminAccount.findUnique({ where: { id: adminId }, select: adminSelect }),
            prisma.adminRole.findUnique({ where: { name: roleName ?? "" } }),
        ]);
        if (!target) throw new AppError("Administrateur introuvable", 404, "NOT_FOUND");
        if (!role) throw new AppError(`Rôle inconnu : ${roleName}`, 400, "UNKNOWN_ROLE");

        const wasSuperAdmin = target.roles.some((r) => r.admin_role.name === SUPER_ADMIN_ROLE);
        if (wasSuperAdmin || role.name === SUPER_ADMIN_ROLE) assertSuperAdmin(actor);
        if (wasSuperAdmin && role.name !== SUPER_ADMIN_ROLE) await AdminManagementService.assertNotLastActiveSuperAdmin(target);

        await prisma.$transaction([
            prisma.adminAccountRole.deleteMany({ where: { admin_account_id: adminId } }),
            prisma.adminAccountRole.create({ data: { admin_account_id: adminId, admin_role_id: role.id } }),
        ]);
        const updated = await prisma.adminAccount.findUniqueOrThrow({ where: { id: adminId }, select: adminSelect });
        return { before: target.roles.map((r) => r.admin_role.name), admin: toAdminView(updated) };
    }

    /** Garde-fou : la plateforme doit toujours garder au moins un super administrateur actif. */
    private static async assertNotLastActiveSuperAdmin(target: AdminRow) {
        if (!target.roles.some((r) => r.admin_role.name === SUPER_ADMIN_ROLE) || target.status !== "ACTIVE") return;
        const activeSuperAdmins = await prisma.adminAccount.count({
            where: { status: "ACTIVE", roles: { some: { admin_role: { name: SUPER_ADMIN_ROLE } } } },
        });
        if (activeSuperAdmins <= 1) {
            throw new AppError("Impossible : c'est le dernier super administrateur actif", 409, "LAST_SUPER_ADMIN");
        }
    }

    // =====================================================
    // ROLES ET PERMISSIONS
    // =====================================================

    static async listPermissions() {
        return prisma.adminPermission.findMany({ orderBy: { code: "asc" }, select: { id: true, code: true, description: true } });
    }

    static async listRoles() {
        const roles = await prisma.adminRole.findMany({
            orderBy: { created_at: "asc" },
            include: {
                permissions: { include: { admin_permission: { select: { id: true, code: true, description: true } } } },
                _count: { select: { accounts: true } },
            },
        });
        return roles.map((role) => ({
            id: role.id,
            name: role.name,
            description: role.description,
            created_at: role.created_at,
            admin_count: role._count.accounts,
            // super_admin a implicitement toutes les permissions et n'est pas modifiable
            locked: role.name === SUPER_ADMIN_ROLE,
            permissions: role.permissions.map((p) => p.admin_permission).sort((a, b) => a.code.localeCompare(b.code)),
        }));
    }

    private static async resolvePermissionIds(codes: unknown) {
        if (!Array.isArray(codes) || codes.some((c) => typeof c !== "string")) {
            throw new AppError("permissions doit être une liste de codes", 400, "VALIDATION_ERROR");
        }
        const unique = [...new Set(codes as string[])];
        const found = await prisma.adminPermission.findMany({ where: { code: { in: unique } }, select: { id: true, code: true } });
        const unknown = unique.filter((code) => !found.some((p) => p.code === code));
        if (unknown.length) throw new AppError(`Permissions inconnues : ${unknown.join(", ")}`, 400, "UNKNOWN_PERMISSION");
        return found;
    }

    static async createRole(name: string, description: string | undefined, permissionCodes: unknown) {
        const normalized = (name ?? "").trim().toLowerCase();
        if (!ROLE_NAME_PATTERN.test(normalized)) {
            throw new AppError("Nom de rôle invalide : 3 à 40 caractères, minuscules, chiffres et _", 400, "VALIDATION_ERROR");
        }
        if (await prisma.adminRole.findUnique({ where: { name: normalized } })) {
            throw new AppError("Un rôle porte déjà ce nom", 409, "ROLE_EXISTS");
        }
        const permissions = await AdminManagementService.resolvePermissionIds(permissionCodes ?? []);

        const role = await prisma.adminRole.create({
            data: {
                name: normalized,
                description: description?.trim() || null,
                permissions: { create: permissions.map((p) => ({ admin_permission_id: p.id })) },
            },
        });
        return { id: role.id, name: role.name, permissions: permissions.map((p) => p.code) };
    }

    static async updateRoleDefinition(roleId: string, description: string | undefined, permissionCodes: unknown) {
        const role = await prisma.adminRole.findUnique({
            where: { id: roleId },
            include: { permissions: { include: { admin_permission: { select: { code: true } } } } },
        });
        if (!role) throw new AppError("Rôle introuvable", 404, "NOT_FOUND");
        if (role.name === SUPER_ADMIN_ROLE) throw new AppError("Le rôle super_admin n'est pas modifiable", 409, "ROLE_LOCKED");

        const permissions = await AdminManagementService.resolvePermissionIds(permissionCodes);
        await prisma.$transaction([
            prisma.adminRolePermission.deleteMany({ where: { admin_role_id: roleId } }),
            prisma.adminRolePermission.createMany({ data: permissions.map((p) => ({ admin_role_id: roleId, admin_permission_id: p.id })) }),
            prisma.adminRole.update({ where: { id: roleId }, data: { description: description?.trim() || null } }),
        ]);
        return {
            id: role.id, name: role.name,
            before: role.permissions.map((p) => p.admin_permission.code).sort(),
            after: permissions.map((p) => p.code).sort(),
        };
    }

    static async deleteRole(roleId: string) {
        const role = await prisma.adminRole.findUnique({ where: { id: roleId }, include: { _count: { select: { accounts: true } } } });
        if (!role) throw new AppError("Rôle introuvable", 404, "NOT_FOUND");
        if (role.name === SUPER_ADMIN_ROLE) throw new AppError("Le rôle super_admin ne peut pas être supprimé", 409, "ROLE_LOCKED");
        if (role._count.accounts > 0) {
            throw new AppError(`Ce rôle est attribué à ${role._count.accounts} administrateur(s) : réattribuez-les d'abord`, 409, "ROLE_IN_USE");
        }
        // les liens rôle-permission sont supprimés en cascade (schéma)
        await prisma.adminRole.delete({ where: { id: roleId } });
        return { id: role.id, name: role.name };
    }

    // =====================================================
    // JOURNAL DE SECURITE
    // =====================================================

    static async listSecurityLogs(query: Record<string, unknown>) {
        const page = Math.max(1, Number(query.page) || 1);
        const pageSize = Math.min(100, Math.max(1, Number(query.page_size) || 30));
        const action = typeof query.action === "string" && query.action ? query.action : undefined;
        const accountId = typeof query.account_id === "string" && query.account_id ? query.account_id : undefined;
        const from = typeof query.from === "string" && query.from ? new Date(query.from) : undefined;
        if (from && Number.isNaN(from.getTime())) throw new AppError("from : date invalide", 400, "VALIDATION_ERROR");

        // journal des administrateurs : l'activité des comptes marchands a sa propre table (client_activity_logs)
        const where: Prisma.SecurityLogWhereInput = {
            ...(action ? { action } : {}),
            ...(accountId ? { account_id: accountId } : {}),
            ...(from ? { created_at: { gte: from } } : {}),
        };

        const [items, total, actions] = await Promise.all([
            prisma.securityLog.findMany({ where, orderBy: { created_at: "desc" }, skip: (page - 1) * pageSize, take: pageSize }),
            prisma.securityLog.count({ where }),
            prisma.securityLog.findMany({ distinct: ["action"], select: { action: true }, orderBy: { action: "asc" } }),
        ]);

        // Nom de l'auteur, résolu au moment de la lecture (comptes admin et client)
        const ids = [...new Set(items.map((i) => i.account_id).filter((id): id is string => !!id && /^[0-9a-f-]{36}$/i.test(id)))];
        const [admins, clients] = await Promise.all([
            prisma.adminAccount.findMany({ where: { id: { in: ids } }, select: { id: true, email: true, firstname: true, lastname: true } }),
            prisma.clientAccount.findMany({ where: { id: { in: ids } }, select: { id: true, email: true, firstname: true, lastname: true } }),
        ]);
        const accounts = new Map([...admins, ...clients].map((a) => [a.id, a]));

        return {
            items: items.map((item) => ({ ...item, account: item.account_id ? accounts.get(item.account_id) ?? null : null })),
            total,
            page,
            page_size: pageSize,
            actions: actions.map((a) => a.action),
        };
    }
}
