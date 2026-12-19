import axios from "axios";
import type { NextFunction, Request, Response } from "express";
import { AppError } from "@app/shared";
import { config } from "../config/config";

/** Utilisateur du dashboard, transmis par le gateway (requireAuth -> x-user-data). */
export interface DashboardUser {
    account_id: string;
    account_type: string;
    /** Workspace actif du jeton. */
    workspace_id?: string | null;
}

declare global {
    // eslint-disable-next-line @typescript-eslint/no-namespace
    namespace Express {
        interface Request {
            dashboardUser?: DashboardUser;
        }
    }
}

/** Accès membre validé récemment : (account_id:workspace_id) -> expiration. */
const ACCESS_TTL_MS = 60_000;
const accessCache = new Map<string, number>();

/**
 * Routes du dashboard : session utilisateur vérifiée par le gateway, qui
 * transmet l'identité dans x-user-data. On vérifie ensuite auprès de
 * l'auth-service que l'utilisateur appartient bien au workspace demandé.
 */
export async function requireWorkspaceMember(req: Request, _res: Response, next: NextFunction) {
    try {
        const header = req.headers["x-user-data"];
        if (typeof header !== "string") throw new AppError("Non authentifié", 401, "UNAUTHORIZED");

        let user: Partial<DashboardUser>;
        try {
            user = JSON.parse(header);
        } catch {
            throw new AppError("Non authentifié", 401, "UNAUTHORIZED");
        }
        if (!user.account_id || user.account_type !== "client") {
            throw new AppError("Accès réservé aux comptes clients", 403, "FORBIDDEN");
        }

        const workspaceId = String(req.params.workspace_id ?? "");
        if (!/^[0-9a-f-]{36}$/i.test(workspaceId)) throw new AppError("workspace_id invalide", 400, "VALIDATION_ERROR");
        // les droits du jeton sont ceux du workspace actif uniquement
        if (user.workspace_id?.toLowerCase() !== workspaceId.toLowerCase()) {
            throw new AppError("Cette ressource appartient à un autre de vos workspaces : sélectionnez-le d'abord", 403, "FORBIDDEN");
        }

        const cacheKey = `${user.account_id}:${workspaceId}`;
        if ((accessCache.get(cacheKey) ?? 0) < Date.now()) {
            let workspace: { owner?: { id: string }; members?: { account: { id: string } }[] } | undefined;
            try {
                const response = await axios.get(`${config.auth_service_url}/client/workspace/${workspaceId}`, {
                    timeout: 10_000,
                    headers: { "x-user-data": header },
                });
                workspace = response.data?.data;
            } catch (error: any) {
                if (error.response?.status === 404) throw new AppError("Workspace introuvable", 404, "WORKSPACE_NOT_FOUND");
                throw new AppError("Impossible de vérifier l'accès au workspace", 503, "SERVICE_UNAVAILABLE");
            }

            const isMember = workspace?.owner?.id === user.account_id
                || (workspace?.members ?? []).some((member) => member.account.id === user.account_id);
            if (!isMember) throw new AppError("Vous n'êtes pas membre de ce workspace", 403, "FORBIDDEN");

            accessCache.set(cacheKey, Date.now() + ACCESS_TTL_MS);
        }

        req.dashboardUser = { account_id: user.account_id, account_type: user.account_type };
        next();
    } catch (error) {
        next(error);
    }
}
