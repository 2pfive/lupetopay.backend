import { AppError } from "@app/shared";
import { prisma } from "../lib/prisma.client";
import type { account_status, workspace_status } from "../generated/prisma/enums";

const ACCOUNT_STATUSES: account_status[] = ["ACTIVE", "SUSPENDED", "INACTIVE"];
const WORKSPACE_STATUSES: workspace_status[] = ["ACTIVE", "SUSPENDED", "DISABLED"];

const accountSelect = { id: true, email: true, firstname: true, lastname: true } as const;

/**
 * Gestion des comptes marchands (clients) et des workspaces depuis la console.
 * Suspendre ou désactiver un compte ferme immédiatement ses sessions ; suspendre un
 * workspace bloque l'API de paiement pour toutes ses applications (contrôle du payment-service).
 */
interface AccountWorkspaces {
    last_workspace_id: string | null;
    owned_workspaces: { id: string; name: string; status: string }[];
    workspaces: { workspace: { id: string; name: string; status: string }; role: { name: string } | null }[];
}

/** Workspace actif d'un compte : le dernier utilisé s'il est encore accessible, sinon le premier. */
function activeWorkspaceOf(account: AccountWorkspaces) {
    const all = [
        ...account.owned_workspaces.map((w) => ({ id: w.id, name: w.name, status: w.status, membership: "owner" as const, role: "super_admin" as string | null })),
        ...account.workspaces
            .filter((m) => !account.owned_workspaces.some((w) => w.id === m.workspace.id))
            .map((m) => ({ id: m.workspace.id, name: m.workspace.name, status: m.workspace.status, membership: "member" as const, role: m.role?.name ?? null })),
    ];
    return all.find((w) => w.id === account.last_workspace_id) ?? all[0] ?? null;
}

export class ClientManagementService {

    static async listClients(query: Record<string, unknown>) {
        const page = Number(query.page) > 0 ? Number(query.page) : 1;
        const page_size = Math.min(Number(query.page_size) > 0 ? Number(query.page_size) : 30, 100);
        const q = typeof query.q === "string" ? query.q.trim() : "";
        const status = typeof query.status === "string" && ACCOUNT_STATUSES.includes(query.status as account_status)
            ? (query.status as account_status) : undefined;

        const where = {
            ...(status ? { status } : {}),
            ...(q ? {
                OR: [
                    { email: { contains: q, mode: "insensitive" as const } },
                    { firstname: { contains: q, mode: "insensitive" as const } },
                    { lastname: { contains: q, mode: "insensitive" as const } },
                    { telephone: { contains: q } },
                ],
            } : {}),
        };

        const [rows, total, counts] = await Promise.all([
            prisma.clientAccount.findMany({
                where,
                orderBy: { created_at: "desc" },
                skip: (page - 1) * page_size,
                take: page_size,
                include: {
                    owned_workspaces: { select: { id: true, name: true, status: true } },
                    workspaces: { include: { workspace: { select: { id: true, name: true, status: true } }, role: { select: { name: true } } } },
                    identities: { select: { provider: true } },
                },
            }),
            prisma.clientAccount.count({ where }),
            prisma.clientAccount.groupBy({ by: ["status"], _count: { _all: true } }),
        ]);

        // dernière connexion réussie de chaque compte de la page (une seule requête)
        const lastLogins = rows.length ? await prisma.clientActivityLog.groupBy({
            by: ["account_id"],
            where: { action: "CLIENT_LOGIN_SUCCESS", account_id: { in: rows.map((r) => r.id) } },
            _max: { created_at: true },
        }) : [];
        const lastLoginById = new Map(lastLogins.map((l) => [l.account_id, l._max.created_at]));

        return {
            items: rows.map((row) => ({
                id: row.id,
                email: row.email,
                firstname: row.firstname,
                lastname: row.lastname,
                telephone: row.telephone,
                status: row.status,
                created_at: row.created_at,
                two_factor: row.totp_enabled,
                providers: [...(row.password_hash ? ["password"] : []), ...row.identities.map((i) => i.provider)],
                workspace: activeWorkspaceOf(row),
                workspaces_count: new Set([...row.owned_workspaces.map((w) => w.id), ...row.workspaces.map((m) => m.workspace.id)]).size,
                last_login_at: lastLoginById.get(row.id) ?? null,
            })),
            total,
            page,
            page_size,
            counts: Object.fromEntries(counts.map((c) => [c.status, c._count._all])),
        };
    }

    static async getClient(id: string) {
        const account = await prisma.clientAccount.findUnique({
            where: { id },
            include: {
                owned_workspaces: { select: { id: true, name: true, code: true, status: true } },
                workspaces: { include: { workspace: { select: { id: true, name: true, code: true, status: true } }, role: { select: { name: true } } } },
                identities: { select: { provider: true, created_at: true } },
                roles: { include: { client_role: { select: { name: true } } } },
            },
        });
        if (!account) throw new AppError("Compte introuvable", 404);

        const [sessions, activity] = await Promise.all([
            prisma.refreshToken.findMany({
                where: { account_id: id, account_type: "client", revoked_at: null, expires_at: { gt: new Date() } },
                orderBy: { created_at: "desc" },
                select: { id: true, ip_address: true, user_agent: true, created_at: true },
            }),
            prisma.clientActivityLog.findMany({
                where: { account_id: id },
                orderBy: { created_at: "desc" },
                take: 25,
                select: { id: true, action: true, ip_address: true, user_agent: true, details: true, created_at: true, workspace_id: true },
            }),
        ]);

        const { password_hash, totp_secret, totp_last_step, ...safe } = account;
        return {
            ...safe,
            /** Workspace dans lequel le compte est connecté (le dernier utilisé). */
            active_workspace: activeWorkspaceOf(account),
            has_password: !!password_hash,
            roles: account.roles.map((r) => r.client_role.name),
            sessions,
            activity,
        };
    }

    static async setClientStatus(id: string, status: unknown, reason: unknown) {
        if (!ACCOUNT_STATUSES.includes(status as account_status)) throw new AppError("Statut invalide (ACTIVE, SUSPENDED ou INACTIVE)", 400);
        const next = status as account_status;
        if (next !== "ACTIVE" && (typeof reason !== "string" || reason.trim().length < 5)) {
            throw new AppError("Indiquez le motif (5 caractères minimum)", 400);
        }

        const account = await prisma.clientAccount.findUnique({ where: { id }, select: { id: true, email: true, status: true } });
        if (!account) throw new AppError("Compte introuvable", 404);
        if (account.status === next) throw new AppError("Le compte a déjà ce statut", 409);

        const [updated] = await prisma.$transaction([
            prisma.clientAccount.update({ where: { id }, data: { status: next }, select: { id: true, email: true, status: true } }),
            // un compte suspendu ou désactivé perd immédiatement ses sessions
            ...(next !== "ACTIVE" ? [prisma.refreshToken.updateMany({
                where: { account_id: id, account_type: "client", revoked_at: null },
                data: { revoked_at: new Date() },
            })] : []),
        ]);
        return { before: account.status, account: updated, reason: typeof reason === "string" ? reason.trim() : null };
    }

    static async setWorkspaceStatus(id: string, status: unknown, reason: unknown) {
        if (!WORKSPACE_STATUSES.includes(status as workspace_status)) throw new AppError("Statut invalide (ACTIVE, SUSPENDED ou DISABLED)", 400);
        const next = status as workspace_status;
        if (next !== "ACTIVE" && (typeof reason !== "string" || reason.trim().length < 5)) {
            throw new AppError("Indiquez le motif (5 caractères minimum)", 400);
        }

        const workspace = await prisma.workspace.findUnique({ where: { id }, select: { id: true, name: true, status: true } });
        if (!workspace) throw new AppError("Workspace introuvable", 404);
        if (workspace.status === next) throw new AppError("Le workspace a déjà ce statut", 409);

        const updated = await prisma.workspace.update({
            where: { id },
            data: { status: next, status_reason: next === "ACTIVE" ? null : String(reason).trim(), status_changed_at: new Date() },
            select: { id: true, name: true, status: true, status_reason: true, status_changed_at: true },
        });
        return { before: workspace.status, workspace: updated };
    }

    /** Lecture interne (payment-service) : le workspace peut-il encaisser ? */
    static async workspaceStatus(id: string) {
        const workspace = await prisma.workspace.findUnique({ where: { id }, select: { id: true, status: true } });
        if (!workspace) throw new AppError("Workspace introuvable", 404);
        return workspace;
    }
}

export { accountSelect };


/** Journal des comptes marchands pour la console : tous les workspaces, filtrable. */
export async function listClientActivityLogs(query: Record<string, unknown>) {
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(query.page_size) || 30));
    const str = (v: unknown) => (typeof v === "string" && v ? v : undefined);
    const uuid = (v: unknown) => (typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v) ? v : undefined);
    const from = str(query.from) ? new Date(String(query.from)) : undefined;
    if (from && Number.isNaN(from.getTime())) throw new AppError("from : date invalide", 400, "VALIDATION_ERROR");

    const where = {
        ...(str(query.action) ? { action: str(query.action) } : {}),
        ...(uuid(query.account_id) ? { account_id: uuid(query.account_id) } : {}),
        ...(uuid(query.workspace_id) ? { workspace_id: uuid(query.workspace_id) } : {}),
        ...(from ? { created_at: { gte: from } } : {}),
    };

    const [items, total, actions] = await Promise.all([
        prisma.clientActivityLog.findMany({ where, orderBy: { created_at: "desc" }, skip: (page - 1) * pageSize, take: pageSize }),
        prisma.clientActivityLog.count({ where }),
        prisma.clientActivityLog.findMany({ distinct: ["action"], select: { action: true }, orderBy: { action: "asc" } }),
    ]);

    const accountIds = [...new Set(items.map((i) => i.account_id).filter((v): v is string => !!v))];
    const workspaceIds = [...new Set(items.map((i) => i.workspace_id).filter((v): v is string => !!v))];
    const [clients, workspaces] = await Promise.all([
        accountIds.length ? prisma.clientAccount.findMany({ where: { id: { in: accountIds } }, select: { id: true, email: true, firstname: true, lastname: true } }) : [],
        workspaceIds.length ? prisma.workspace.findMany({ where: { id: { in: workspaceIds } }, select: { id: true, name: true } }) : [],
    ]);
    const clientById = new Map(clients.map((c) => [c.id, c]));
    const workspaceById = new Map(workspaces.map((w) => [w.id, w]));

    return {
        items: items.map((item) => ({
            ...item,
            account: item.account_id ? clientById.get(item.account_id) ?? null : null,
            workspace: item.workspace_id ? workspaceById.get(item.workspace_id) ?? null : null,
        })),
        total,
        page,
        page_size: pageSize,
        actions: actions.map((a) => a.action),
    };
}
