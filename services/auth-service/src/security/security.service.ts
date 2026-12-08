import crypto from "node:crypto";
import { AppError } from "@app/shared";
import { prisma } from "../lib/prisma.client";
import { comparePasswords } from "../lib/helper";
import { config } from "../config/config";
import { hashToken } from "../lib/jsonwebtoken";
import { buildOtpauthUrl, decryptSecret, encryptSecret, generateSecret, verifyTotp } from "./totp";

const RECOVERY_CODE_COUNT = 10;
/** Rôles qu'un propriétaire peut attribuer ; « super_admin » est réservé au propriétaire. */
const ASSIGNABLE_ROLES = ["admin", "developer"];

// ----- comptes concernés : marchands (client) et administrateurs (admin) -----

export type AccountKind = "client" | "admin";

interface TwoFactorAccount {
    id: string;
    email: string;
    password_hash: string | null;
    totp_secret: string | null;
    totp_enabled: boolean;
    totp_enabled_at: Date | null;
    totp_last_step: number | null;
}

/** Les deux tables ont les mêmes colonnes 2FA : on choisit simplement le bon délégué Prisma. */
const accounts = (kind: AccountKind): any => (kind === "admin" ? prisma.adminAccount : prisma.clientAccount);
const recoveryCodes = (kind: AccountKind): any => (kind === "admin" ? prisma.adminRecoveryCode : prisma.clientRecoveryCode);

// ----- limitation des essais de code (en mémoire : suffisant pour une instance) -----

const MAX_FAILURES = 5;
const LOCK_MS = 10 * 60 * 1000;
const failures = new Map<string, { count: number; until: number }>();

function assertNotLocked(key: string) {
    const entry = failures.get(key);
    if (entry && entry.count >= MAX_FAILURES && entry.until > Date.now()) {
        const minutes = Math.ceil((entry.until - Date.now()) / 60000);
        throw new AppError(`Trop de tentatives. Réessayez dans ${minutes} min.`, 429, "TOO_MANY_ATTEMPTS");
    }
}

function recordFailure(key: string) {
    const now = Date.now();
    const entry = failures.get(key);
    const count = entry && entry.until > now ? entry.count + 1 : 1;
    failures.set(key, { count, until: now + LOCK_MS });
}

const clearFailures = (key: string) => failures.delete(key);
const lockKey = (kind: AccountKind, id: string) => `${kind}:${id}`;

// ----- codes de secours -----

function hashRecoveryCode(code: string): string {
    const normalized = code.replace(/[\s-]/g, "").toLowerCase();
    return crypto.createHmac("sha256", config.refresh_secret!).update(`recovery:${normalized}`).digest("hex");
}

function generateRecoveryCodes(): string[] {
    return Array.from({ length: RECOVERY_CODE_COUNT }, () => {
        const raw = crypto.randomBytes(5).toString("hex");
        return `${raw.slice(0, 5)}-${raw.slice(5)}`;
    });
}

async function replaceRecoveryCodes(accountId: string, kind: AccountKind): Promise<string[]> {
    const codes = generateRecoveryCodes();
    await prisma.$transaction([
        recoveryCodes(kind).deleteMany({ where: { account_id: accountId } }),
        recoveryCodes(kind).createMany({
            data: codes.map((code) => ({ account_id: accountId, code_hash: hashRecoveryCode(code) })),
        }),
    ]);
    return codes;
}

export interface SessionMeta {
    ip_address?: string | null;
    user_agent?: string | null;
}

export class SecurityService {

    private static async getAccount(accountId: string, kind: AccountKind = "client"): Promise<TwoFactorAccount> {
        const account = await accounts(kind).findUnique({ where: { id: accountId } });
        if (!account) throw new AppError("Compte introuvable", 404);
        return account;
    }

    /**
     * Vérifie un code de connexion : TOTP, sinon code de secours (consommé).
     * Lève 401 si invalide ; compte les échecs pour bloquer le brute force.
     */
    static async verifySecondFactor(
        account: { id: string; totp_secret: string | null; totp_last_step: number | null },
        code: string,
        kind: AccountKind = "client",
    ) {
        const key = lockKey(kind, account.id);
        assertNotLocked(key);
        const input = String(code ?? "").trim();
        if (!input || !account.totp_secret) throw new AppError("Code de vérification requis", 401, "TWO_FACTOR_REQUIRED");

        if (/^\d[\d\s]{5,}$/.test(input)) {
            const step = verifyTotp(decryptSecret(account.totp_secret), input, account.totp_last_step);
            if (step !== null) {
                // mise à jour conditionnelle : deux requêtes simultanées ne peuvent pas rejouer le même code
                const { count } = await accounts(kind).updateMany({
                    where: { id: account.id, OR: [{ totp_last_step: null }, { totp_last_step: { lt: step } }] },
                    data: { totp_last_step: step },
                });
                if (count === 1) {
                    clearFailures(key);
                    return { method: "totp" as const };
                }
            }
        } else {
            const { count } = await recoveryCodes(kind).updateMany({
                where: { account_id: account.id, code_hash: hashRecoveryCode(input), used_at: null },
                data: { used_at: new Date() },
            });
            if (count === 1) {
                clearFailures(key);
                return { method: "recovery" as const };
            }
        }

        recordFailure(key);
        throw new AppError("Code de vérification invalide", 401, "INVALID_TWO_FACTOR_CODE");
    }

    // ----- 2FA -----

    static async twoFactorStatus(accountId: string, kind: AccountKind = "client") {
        const account = await this.getAccount(accountId, kind);
        const remaining = account.totp_enabled
            ? await recoveryCodes(kind).count({ where: { account_id: accountId, used_at: null } })
            : 0;
        return {
            enabled: account.totp_enabled,
            enabled_at: account.totp_enabled_at,
            recovery_codes_remaining: remaining,
            /** compte Google sans mot de passe : la 2FA ne protège que la connexion par mot de passe */
            has_password: !!account.password_hash,
        };
    }

    static async getOverview(accountId: string, currentRefreshToken?: string) {
        return {
            two_factor: await this.twoFactorStatus(accountId, "client"),
            sessions: await this.listSessions(accountId, currentRefreshToken),
        };
    }

    /** Étape 1 : génère un secret (non actif) à scanner dans l'application d'authentification. */
    static async startSetup(accountId: string, kind: AccountKind = "client") {
        const account = await this.getAccount(accountId, kind);
        if (account.totp_enabled) throw new AppError("La double authentification est déjà activée", 409);

        const secret = generateSecret();
        await accounts(kind).update({ where: { id: accountId }, data: { totp_secret: encryptSecret(secret), totp_last_step: null } });
        const issuer = kind === "admin" ? "LupetoPay Admin" : "LupetoPay";
        return { secret, otpauth_url: buildOtpauthUrl(secret, account.email, issuer) };
    }

    /** Étape 2 : l'utilisateur prouve qu'il lit les codes ; la 2FA devient active, codes de secours émis. */
    static async enable(accountId: string, code: string, kind: AccountKind = "client") {
        const key = lockKey(kind, accountId);
        assertNotLocked(key);
        const account = await this.getAccount(accountId, kind);
        if (account.totp_enabled) throw new AppError("La double authentification est déjà activée", 409);
        if (!account.totp_secret) throw new AppError("Lancez d'abord la configuration", 400);

        const step = verifyTotp(decryptSecret(account.totp_secret), code);
        if (step === null) {
            recordFailure(key);
            throw new AppError("Code invalide. Vérifiez l'heure de votre téléphone et réessayez.", 400, "INVALID_TWO_FACTOR_CODE");
        }
        clearFailures(key);

        await accounts(kind).update({
            where: { id: accountId },
            data: { totp_enabled: true, totp_enabled_at: new Date(), totp_last_step: step },
        });
        return { recovery_codes: await replaceRecoveryCodes(accountId, kind) };
    }

    private static async assertPasswordAndCode(accountId: string, password: string, code: string, kind: AccountKind) {
        const key = lockKey(kind, accountId);
        assertNotLocked(key);
        const account = await this.getAccount(accountId, kind);
        if (!account.totp_enabled) throw new AppError("La double authentification n'est pas activée", 400);

        if (account.password_hash) {
            const ok = password ? await comparePasswords(account.password_hash, password) : false;
            if (!ok) {
                recordFailure(key);
                throw new AppError("Mot de passe incorrect", 400, "INVALID_PASSWORD");
            }
        }
        await this.verifySecondFactor(account, code, kind);
        return account;
    }

    static async disable(accountId: string, password: string, code: string, kind: AccountKind = "client") {
        await this.assertPasswordAndCode(accountId, password, code, kind);
        await prisma.$transaction([
            recoveryCodes(kind).deleteMany({ where: { account_id: accountId } }),
            accounts(kind).update({
                where: { id: accountId },
                data: { totp_enabled: false, totp_enabled_at: null, totp_secret: null, totp_last_step: null },
            }),
        ]);
        return { enabled: false };
    }

    static async regenerateRecoveryCodes(accountId: string, password: string, code: string, kind: AccountKind = "client") {
        await this.assertPasswordAndCode(accountId, password, code, kind);
        return { recovery_codes: await replaceRecoveryCodes(accountId, kind) };
    }

    // ----- sessions -----

    static async listSessions(accountId: string, currentRefreshToken?: string, accountType: "client" | "admin" = "client") {
        const currentHash = currentRefreshToken ? hashToken(currentRefreshToken) : null;
        const rows = await prisma.refreshToken.findMany({
            where: { account_id: accountId, account_type: accountType, revoked_at: null, expires_at: { gt: new Date() } },
            orderBy: { created_at: "desc" },
        });
        return rows.map((row) => ({
            id: row.id,
            ip_address: row.ip_address,
            user_agent: row.user_agent,
            last_active_at: row.created_at,
            current: currentHash !== null && row.token === currentHash,
        }));
    }

    static async revokeSession(accountId: string, sessionId: string, accountType: "client" | "admin" = "client") {
        const { count } = await prisma.refreshToken.updateMany({
            where: { id: sessionId, account_id: accountId, account_type: accountType, revoked_at: null },
            data: { revoked_at: new Date() },
        });
        if (count === 0) throw new AppError("Session introuvable", 404);
        return { id: sessionId };
    }

    static async revokeOtherSessions(accountId: string, currentRefreshToken?: string, accountType: "client" | "admin" = "client") {
        if (!currentRefreshToken) throw new AppError("Session courante introuvable : reconnectez-vous", 400);
        const { count } = await prisma.refreshToken.updateMany({
            where: { account_id: accountId, account_type: accountType, revoked_at: null, NOT: { token: hashToken(currentRefreshToken) } },
            data: { revoked_at: new Date() },
        });
        return { revoked: count };
    }

    // ----- rôles du workspace -----

    static async listRoles() {
        const roles = await prisma.clientRole.findMany({
            where: { name: { in: [...ASSIGNABLE_ROLES, "super_admin"] } },
            include: { permissions: { include: { client_permission: true } } },
        });
        return roles
            .map((role) => ({
                id: role.id,
                name: role.name,
                description: role.description,
                assignable: ASSIGNABLE_ROLES.includes(role.name),
                permissions: role.permissions
                    .map((p) => ({ code: p.client_permission.code, description: p.client_permission.description }))
                    .sort((a, b) => a.code.localeCompare(b.code)),
            }))
            .sort((a, b) => Number(b.name === "super_admin") - Number(a.name === "super_admin") || a.name.localeCompare(b.name));
    }

    static async changeMemberRole(workspaceId: string, targetId: string, roleName: string, requesterId: string) {
        if (!ASSIGNABLE_ROLES.includes(roleName)) throw new AppError("Rôle non attribuable", 400);

        const workspace = await prisma.workspace.findUnique({ where: { id: workspaceId } });
        if (!workspace) throw new AppError("Workspace introuvable", 404);
        if (workspace.owner_id !== requesterId) throw new AppError("Seul le propriétaire peut modifier le rôle d'un membre", 403);
        if (targetId === workspace.owner_id) throw new AppError("Le rôle du propriétaire ne peut pas être modifié", 400);

        const member = await prisma.workspaceMember.findUnique({
            where: { workspace_id_account_id: { workspace_id: workspaceId, account_id: targetId } },
            include: { role: true },
        });
        if (!member) throw new AppError("Membre introuvable dans ce workspace", 404);

        const role = await prisma.clientRole.findUnique({ where: { name: roleName } });
        if (!role) throw new AppError("Rôle introuvable", 404);

        await prisma.$transaction([
            prisma.workspaceMember.update({
                where: { workspace_id_account_id: { workspace_id: workspaceId, account_id: targetId } },
                data: { role_id: role.id },
            }),
            prisma.clientAccountRole.deleteMany({ where: { client_account_id: targetId } }),
            prisma.clientAccountRole.create({ data: { client_account_id: targetId, client_role_id: role.id } }),
            // le jeton d'accès embarque les permissions : on invalide les sessions pour qu'elles se rafraîchissent
            prisma.refreshToken.updateMany({
                where: { account_id: targetId, account_type: "client", revoked_at: null },
                data: { revoked_at: new Date() },
            }),
        ]);
        return { account_id: targetId, before: member.role?.name ?? null, after: role.name };
    }

    // ----- journal d'activité du workspace -----

    /**
     * Événements de sécurité du workspace : ceux qui le citent (invitations, membres…) et les
     * connexions / déconnexions / changements de ses membres. Réservé au propriétaire et aux
     * administrateurs : le journal expose les adresses IP des collègues.
     */
    static async listWorkspaceLogs(workspaceId: string, requesterId: string, query: Record<string, unknown>) {
        const workspace = await prisma.workspace.findUnique({
            where: { id: workspaceId },
            include: { members: { include: { role: true } } },
        });
        if (!workspace) throw new AppError("Workspace introuvable", 404);

        const me = workspace.members.find((m) => m.account_id === requesterId);
        const allowed = workspace.owner_id === requesterId || me?.role?.name === "admin" || me?.role?.name === "super_admin";
        if (!allowed) throw new AppError("Réservé au propriétaire et aux administrateurs du workspace", 403, "FORBIDDEN");

        const page = Number(query.page) > 0 ? Number(query.page) : 1;
        const page_size = Math.min(Number(query.page_size) > 0 ? Number(query.page_size) : 100, 200);
        const from = query.from ? new Date(String(query.from)) : undefined;

        const where = {
            workspace_id: workspaceId,
            ...(query.action ? { action: String(query.action) } : {}),
            ...(from && !Number.isNaN(from.getTime()) ? { created_at: { gte: from } } : {}),
        };

        const [rows, total] = await Promise.all([
            prisma.clientActivityLog.findMany({ where, orderBy: { created_at: "desc" }, skip: (page - 1) * page_size, take: page_size }),
            prisma.clientActivityLog.count({ where }),
        ]);

        const ids = [...new Set(rows.flatMap((r) => [r.account_id, (r.details as any)?.target_id]).filter((v): v is string => typeof v === "string"))];
        const accounts = ids.length
            ? await prisma.clientAccount.findMany({ where: { id: { in: ids } }, select: { id: true, email: true, firstname: true, lastname: true } })
            : [];
        const byId = new Map(accounts.map((a) => [a.id, a]));

        return {
            items: rows.map((row) => ({
                id: row.id,
                action: row.action,
                ip_address: row.ip_address,
                user_agent: row.user_agent,
                created_at: row.created_at,
                details: row.details,
                actor: row.account_id ? byId.get(row.account_id) ?? null : null,
                target: typeof (row.details as any)?.target_id === "string" ? byId.get((row.details as any).target_id) ?? null : null,
            })),
            total,
            page,
            page_size,
        };
    }
}
