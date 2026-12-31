import { currentWorkspaceOf } from "../workspace/current";
import type { Request } from "express";
import { prisma } from "../lib/prisma.client";
import { logger } from "../lib/helper";
import type { Prisma } from "../generated/prisma/client";

/**
 * Actions tracées dans security_logs.
 * Libellés lisibles côté console : admin/src/utils/securityLogs.ts.
 */
export const SECURITY_ACTIONS = {
    ADMIN_LOGIN_SUCCESS: "ADMIN_LOGIN_SUCCESS",
    ADMIN_LOGIN_FAILED: "ADMIN_LOGIN_FAILED",
    LOGOUT: "LOGOUT",
    ADMIN_CREATED: "ADMIN_CREATED",
    ADMIN_STATUS_CHANGED: "ADMIN_STATUS_CHANGED",
    ADMIN_ROLE_CHANGED: "ADMIN_ROLE_CHANGED",
    ROLE_CREATED: "ROLE_CREATED",
    ROLE_UPDATED: "ROLE_UPDATED",
    ROLE_DELETED: "ROLE_DELETED",
    TWO_FACTOR_ENABLED: "TWO_FACTOR_ENABLED",
    TWO_FACTOR_DISABLED: "TWO_FACTOR_DISABLED",
    CLIENT_LOGIN_2FA_FAILED: "CLIENT_LOGIN_2FA_FAILED",
    MEMBER_ROLE_CHANGED: "MEMBER_ROLE_CHANGED",
    CLIENT_LOGIN_SUCCESS: "CLIENT_LOGIN_SUCCESS",
    CLIENT_LOGIN_FAILED: "CLIENT_LOGIN_FAILED",
    INVITATION_SENT: "INVITATION_SENT",
    INVITATION_CANCELLED: "INVITATION_CANCELLED",
    INVITATION_ACCEPTED: "INVITATION_ACCEPTED",
    INVITATION_DECLINED: "INVITATION_DECLINED",
    MEMBER_ADDED: "MEMBER_ADDED",
    MEMBER_REMOVED: "MEMBER_REMOVED",
    PASSWORD_CHANGED: "PASSWORD_CHANGED",
    PASSWORD_RESET_REQUESTED: "PASSWORD_RESET_REQUESTED",
    PASSWORD_RESET: "PASSWORD_RESET",
    SESSION_REVOKED: "SESSION_REVOKED",
    CLIENT_STATUS_CHANGED: "CLIENT_STATUS_CHANGED",
    WORKSPACE_STATUS_CHANGED: "WORKSPACE_STATUS_CHANGED",
    WORKSPACE_SWITCHED: "WORKSPACE_SWITCHED",
    CLIENT_PROFILE_UPDATED: "CLIENT_PROFILE_UPDATED",
    CLIENT_PROFILE_UPDATE_BLOCKED: "CLIENT_PROFILE_UPDATE_BLOCKED",
} as const;

export type SecurityAction = (typeof SECURITY_ACTIONS)[keyof typeof SECURITY_ACTIONS];

interface SecurityEvent {
    action: SecurityAction;
    account_id?: string | null;
    account_type?: "admin" | "client" | null;
    details?: Record<string, unknown>;
}

/** Adresse IP réelle (le service est derrière le gateway). */
function clientIp(req: Request): string | null {
    // posé par le gateway (écrasé à chaque requête) ; x-forwarded-for peut être forgé par l'appelant
    const trusted = req.headers["x-client-ip"];
    if (typeof trusted === "string" && trusted) return trusted;
    const forwarded = req.headers["x-forwarded-for"];
    const first = (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(",")[0]?.trim();
    return first || req.ip || null;
}

/** Workspace actif d'un compte marchand (cf. workspace/current.ts). */
async function workspaceOf(accountId: string | null | undefined): Promise<string | null> {
    if (!accountId || !/^[0-9a-f-]{36}$/i.test(accountId)) return null;
    return (await currentWorkspaceOf(accountId))?.id ?? null;
}

/**
 * Enregistre un événement. Deux journaux distincts, choisis selon l'auteur :
 * - comptes marchands (client) -> client_activity_logs, rattachés à leur workspace ;
 * - administrateurs (et leurs actions sur les clients) -> security_logs.
 * Ne lève jamais : une panne du journal ne doit pas faire échouer l'action journalisée.
 */
export async function recordSecurityEvent(req: Request, event: SecurityEvent) {
    try {
        const accountType = event.account_type ?? req.user?.account_type ?? null;
        const accountId = event.account_id ?? req.user?.account_id ?? null;
        const common = {
            action: event.action,
            ip_address: clientIp(req),
            user_agent: req.headers["user-agent"]?.slice(0, 300) ?? null,
            details: (event.details ?? undefined) as Prisma.InputJsonValue | undefined,
        };

        if (accountType === "client") {
            const fromContext = typeof event.details?.workspace_id === "string" ? (event.details.workspace_id as string) : null;
            await prisma.clientActivityLog.create({
                data: {
                    ...common,
                    account_id: accountId && /^[0-9a-f-]{36}$/i.test(accountId) ? accountId : null,
                    workspace_id: fromContext && /^[0-9a-f-]{36}$/i.test(fromContext)
                        ? fromContext
                        : (typeof req.user?.workspace_id === "string" ? req.user.workspace_id : await workspaceOf(accountId)),
                },
            });
            return;
        }

        await prisma.securityLog.create({ data: { ...common, account_id: accountId, account_type: accountType } });
    } catch (error) {
        logger.error(`Journalisation de ${event.action} impossible`, error);
    }
}

/** Échec de connexion d'un compte client : rattaché au compte s'il existe (jamais d'erreur levée). */
export async function recordClientLoginFailure(req: Request, email: unknown, reason: string) {
    let accountId: string | null = null;
    try {
        if (typeof email === "string" && email) {
            accountId = (await prisma.clientAccount.findUnique({ where: { email }, select: { id: true } }))?.id ?? null;
        }
    } catch {
        // l'enregistrement de l'échec prime sur la recherche du compte
    }
    await recordSecurityEvent(req, {
        action: SECURITY_ACTIONS.CLIENT_LOGIN_FAILED,
        account_id: accountId,
        account_type: "client",
        details: { email: typeof email === "string" ? email.slice(0, 120) : null, reason },
    });
}
