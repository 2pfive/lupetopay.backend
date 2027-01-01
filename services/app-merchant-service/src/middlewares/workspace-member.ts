import axios from "axios";
import type { NextFunction, Request, Response } from "express";
import { AppError, adminFromHeader, assertAdminPermission } from "@app/shared";
import { config } from "../config/config";
import { prisma } from "../lib/prisma.client";

/** Accès membre validé récemment : (account_id:workspace_id) -> expiration. */
const ACCESS_TTL_MS = 60_000;
const accessCache = new Map<string, number>();

interface Caller {
    account_id?: string;
    account_type?: string;
    /** Workspace actif du jeton. */
    workspace_id?: string | null;
}

/** Utilisateur transmis par le gateway ; undefined pour un appel direct entre services. */
export function callerOf(req: Request): Caller | undefined {
    const header = req.headers["x-user-data"];
    if (typeof header !== "string") return undefined;
    try {
        return JSON.parse(header);
    } catch {
        throw new AppError("Non authentifié", 401);
    }
}

/** Lève une erreur si le compte client n'est ni propriétaire ni membre du workspace. */
export async function assertWorkspaceMember(req: Request, workspaceId: string) {
    const user = callerOf(req);
    if (!user) throw new AppError("Non authentifié", 401);
    if (!user.account_id || user.account_type !== "client") throw new AppError("Accès réservé aux comptes clients", 403);
    if (!/^[0-9a-f-]{36}$/i.test(workspaceId)) throw new AppError("workspace_id invalide", 400);
    // les droits du jeton sont ceux du workspace actif uniquement
    if (user.workspace_id?.toLowerCase() !== workspaceId.toLowerCase()) {
        throw new AppError("Cette ressource appartient à un autre de vos workspaces : sélectionnez-le d'abord", 403);
    }

    const cacheKey = `${user.account_id}:${workspaceId}`;
    if ((accessCache.get(cacheKey) ?? 0) >= Date.now()) return;

    let workspace: { owner?: { id: string }; members?: { account: { id: string } }[] } | undefined;
    try {
        const response = await axios.get(`${config.auth_service_url}/client/workspace/${workspaceId}`, {
            timeout: 10_000,
            headers: { "x-user-data": req.headers["x-user-data"] as string },
        });
        workspace = response.data?.data;
    } catch (error: any) {
        if (error.response?.status === 404) throw new AppError("Workspace introuvable", 404);
        if (error.response?.status === 403) throw new AppError("Vous n'êtes pas membre de ce workspace", 403);
        throw new AppError("Impossible de vérifier l'accès au workspace", 503);
    }

    const isMember = workspace?.owner?.id === user.account_id
        || (workspace?.members ?? []).some((member) => member.account.id === user.account_id);
    if (!isMember) throw new AppError("Vous n'êtes pas membre de ce workspace", 403);
    accessCache.set(cacheKey, Date.now() + ACCESS_TTL_MS);
}

/** Réserve une route `/workspaces/:workspace_id/...` aux membres de ce workspace. */
export async function requireWorkspaceMember(req: Request, _res: Response, next: NextFunction) {
    try {
        await assertWorkspaceMember(req, String(req.params.workspace_id ?? ""));
        next();
    } catch (error) {
        next(error);
    }
}

/** Limites d'un workspace : ses membres, ou un administrateur qui peut lire les dossiers KYC. */
export async function requireLimitsReader(req: Request, res: Response, next: NextFunction) {
    try {
        if (callerOf(req)?.account_type !== "admin") return requireWorkspaceMember(req, res, next);
        assertAdminPermission(adminFromHeader(req.headers["x-user-data"]), "kyc:read");
        if (!/^[0-9a-f-]{36}$/i.test(String(req.params.workspace_id))) throw new AppError("workspace_id invalide", 400);
        next();
    } catch (error) {
        next(error);
    }
}

/**
 * Un compte client n'accède qu'aux applications de son workspace. Les administrateurs et les
 * appels entre services (sans x-user-data) ne sont pas filtrés.
 */
export function guardApplication(by: "id" | "code") {
    return async (req: Request, _res: Response, next: NextFunction, value: string) => {
        try {
            if (callerOf(req)?.account_type !== "client") return next();
            if (by === "id" && !/^[0-9a-f-]{36}$/i.test(value)) throw new AppError("Application introuvable", 404);

            const application = await prisma.merchantApplications.findUnique({
                where: by === "id" ? { id: value } : { code: value },
                select: { workspace_id: true },
            });
            if (!application) throw new AppError("Application introuvable", 404);

            await assertWorkspaceMember(req, application.workspace_id);
            next();
        } catch (error) {
            next(error);
        }
    };
}

/** Liste des applications : un compte client doit préciser un workspace dont il fait partie. */
export async function requireListScope(req: Request, _res: Response, next: NextFunction) {
    try {
        if (callerOf(req)?.account_type === "client") {
            await assertWorkspaceMember(req, String(req.query.workspace_id ?? ""));
        }
        next();
    } catch (error) {
        next(error);
    }
}
