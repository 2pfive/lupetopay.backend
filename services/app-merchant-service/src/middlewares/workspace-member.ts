import axios from "axios";
import type { NextFunction, Request, Response } from "express";
import { AppError } from "@app/shared";
import { config } from "../config/config";

/** Accès membre validé récemment : (account_id:workspace_id) -> expiration. */
const ACCESS_TTL_MS = 60_000;
const accessCache = new Map<string, number>();

/**
 * Réserve une route `/workspaces/:workspace_id/...` aux membres de ce workspace.
 * L'identité vient du gateway (x-user-data) ; l'appartenance est vérifiée auprès de l'auth-service.
 */
export async function requireWorkspaceMember(req: Request, _res: Response, next: NextFunction) {
    try {
        const header = req.headers["x-user-data"];
        if (typeof header !== "string") throw new AppError("Non authentifié", 401);

        let user: { account_id?: string; account_type?: string };
        try {
            user = JSON.parse(header);
        } catch {
            throw new AppError("Non authentifié", 401);
        }
        if (!user.account_id || user.account_type !== "client") throw new AppError("Accès réservé aux comptes clients", 403);

        const workspaceId = String(req.params.workspace_id ?? "");
        if (!/^[0-9a-f-]{36}$/i.test(workspaceId)) throw new AppError("workspace_id invalide", 400);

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
                if (error.response?.status === 404) throw new AppError("Workspace introuvable", 404);
                throw new AppError("Impossible de vérifier l'accès au workspace", 503);
            }

            const isMember = workspace?.owner?.id === user.account_id
                || (workspace?.members ?? []).some((member) => member.account.id === user.account_id);
            if (!isMember) throw new AppError("Vous n'êtes pas membre de ce workspace", 403);
            accessCache.set(cacheKey, Date.now() + ACCESS_TTL_MS);
        }
        next();
    } catch (error) {
        next(error);
    }
}
