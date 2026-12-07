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
    const forwarded = req.headers["x-forwarded-for"];
    const first = (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(",")[0]?.trim();
    return first || req.ip || null;
}

/**
 * Enregistre un événement de sécurité. Ne lève jamais : une panne du journal
 * ne doit pas faire échouer l'action journalisée.
 */
export async function recordSecurityEvent(req: Request, event: SecurityEvent) {
    try {
        await prisma.securityLog.create({
            data: {
                action: event.action,
                account_id: event.account_id ?? req.user?.account_id ?? null,
                account_type: event.account_type ?? req.user?.account_type ?? null,
                ip_address: clientIp(req),
                user_agent: req.headers["user-agent"]?.slice(0, 300) ?? null,
                details: (event.details ?? undefined) as Prisma.InputJsonValue | undefined,
            },
        });
    } catch (error) {
        logger.error(`Journalisation de ${event.action} impossible`, error);
    }
}
