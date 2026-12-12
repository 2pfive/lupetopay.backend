import jwt from "jsonwebtoken";
import type { NextFunction, Request, Response } from "express";
import { AppError, isIpAllowed, normalizeIp } from "@app/shared";
import { config } from "../config/config";
import axios from "axios";
import { MerchantAppClient } from "../clients/merchant-app.client";

/** Contexte du marchand authentifié par son token de clé API. */
export interface MerchantContext {
    api_key_id: string;
    application_id: string;
    workspace_id: string;
    environment: "SANDBOX" | "PRODUCTION";
}

declare global {
    // eslint-disable-next-line @typescript-eslint/no-namespace
    namespace Express {
        interface Request {
            merchant?: MerchantContext;
        }
    }
}

interface ApiKeyTokenPayload {
    payload?: {
        api_key_id?: string;
        application_id?: string;
        environment?: string;
    };
}

/** Statut des workspaces (auth-service), mis en cache une minute. */
const WORKSPACE_TTL_MS = 60_000;
const workspaceStatusCache = new Map<string, { status: string; expires_at: number }>();

async function workspaceStatus(workspaceId: string): Promise<string | null> {
    const cached = workspaceStatusCache.get(workspaceId);
    if (cached && cached.expires_at > Date.now()) return cached.status;
    try {
        const response = await axios.get(`${config.auth_service_url}/internal/workspaces/${workspaceId}/status`, {
            timeout: 5_000,
            headers: { "x-service-secret": config.internal_service_secret },
        });
        const status = String(response.data?.data?.status ?? "ACTIVE");
        workspaceStatusCache.set(workspaceId, { status, expires_at: Date.now() + WORKSPACE_TTL_MS });
        return status;
    } catch {
        // auth-service injoignable : on garde la dernière valeur connue, sinon on laisse passer
        // (la clé API et l'application ont déjà été vérifiées) plutôt que de bloquer tous les paiements.
        return cached?.status ?? null;
    }
}

/** État des clés API (auth-service), mis en cache quelques secondes. */
const API_KEY_TTL_MS = 15_000;
const apiKeyCache = new Map<string, { active: boolean; expires_at: number }>();

async function isApiKeyActive(apiKeyId: string): Promise<boolean> {
    const cached = apiKeyCache.get(apiKeyId);
    if (cached && cached.expires_at > Date.now()) return cached.active;
    try {
        const response = await axios.get(`${config.auth_service_url}/internal/api-keys/${apiKeyId}/status`, {
            timeout: 5_000,
            headers: { "x-service-secret": config.internal_service_secret },
        });
        const active = response.data?.data?.active === true;
        apiKeyCache.set(apiKeyId, { active, expires_at: Date.now() + API_KEY_TTL_MS });
        return active;
    } catch {
        // auth-service injoignable : dernière valeur connue, sinon le jeton (15 min au plus) est accepté.
        return cached?.active ?? true;
    }
}

/** IP du client : posée par le gateway (jamais prise dans un en-tête fourni par l'appelant). */
function clientIpOf(req: Request): string {
    const header = req.headers["x-client-ip"];
    const value = Array.isArray(header) ? header[0] : header;
    return normalizeIp(value || req.ip || "");
}

/**
 * Authentifie un appel marchand.
 * Le marchand échange sa paire key/secret contre un token (POST /auth/api-keys/token),
 * signé en RS256 par l'auth-service, puis l'envoie en `Authorization: Bearer`.
 */
export async function requireMerchant(req: Request, _res: Response, next: NextFunction) {
    try {
        const header = req.headers.authorization;
        const token = header?.startsWith("Bearer ") ? header.slice(7).trim() : null;
        if (!token) throw new AppError("Token de clé API manquant", 401, "UNAUTHORIZED");

        let decoded: ApiKeyTokenPayload;
        try {
            decoded = jwt.verify(token, config.api_keys_public_key, { algorithms: ["RS256"] }) as ApiKeyTokenPayload;
        } catch (error) {
            const expired = error instanceof jwt.TokenExpiredError;
            throw new AppError(expired ? "Token de clé API expiré" : "Token de clé API invalide", 401, "UNAUTHORIZED");
        }

        const { api_key_id, application_id, environment } = decoded.payload ?? {};
        if (!api_key_id || !application_id || (environment !== "SANDBOX" && environment !== "PRODUCTION")) {
            throw new AppError("Token de clé API invalide", 401, "UNAUTHORIZED");
        }

        if (!(await isApiKeyActive(api_key_id))) {
            throw new AppError("Clé API révoquée ou expirée", 401, "API_KEY_REVOKED");
        }

        // Console sandbox du dashboard : jamais de clé de production (déjà refusée à la délivrance du token ;
        // ceci couvre un token de production réutilisé dans la console).
        if (req.headers["x-lupetopay-console"] === "sandbox" && environment === "PRODUCTION") {
            throw new AppError("La console sandbox n'accepte pas les clés de production.", 403, "CONSOLE_PRODUCTION_FORBIDDEN");
        }

        const application = await MerchantAppClient.getApplication(application_id);

        if (application.status && application.status !== "VALIDE") {
            throw new AppError("Application marchande suspendue ou désactivée", 403, "APPLICATION_DISABLED");
        }
        // Une clé de production n'est utilisable que si l'application est passée en production.
        if (environment === "PRODUCTION" && application.environment !== "PRODUCTION") {
            throw new AppError("L'application n'est pas en production", 403, "APPLICATION_NOT_IN_PRODUCTION");
        }

        // Workspace suspendu ou désactivé par un administrateur : aucun encaissement.
        const wsStatus = await workspaceStatus(application.workspace_id);
        if (wsStatus === "SUSPENDED" || wsStatus === "DISABLED") {
            throw new AppError("Workspace suspendu : les encaissements sont bloqués. Contactez le support LupétoPay.", 403, "WORKSPACE_SUSPENDED");
        }

        // Whitelist IP : en production, une whitelist vide refuse tout (échec fermé) ;
        // en sandbox, elle n'est appliquée que si le marchand en a défini une.
        const clientIp = clientIpOf(req);
        const allowedOf = (app: typeof application) => (app.white_list ?? []).map((entry) => entry.ip_address);
        let allowedIps = allowedOf(application);

        if (environment === "PRODUCTION" || allowedIps.length > 0) {
            // IP refusée d'après le cache : la whitelist a peut-être été modifiée depuis (ajout d'une IP),
            // on relit l'application avant de refuser.
            if (!isIpAllowed(clientIp, allowedIps)) {
                allowedIps = allowedOf(await MerchantAppClient.getApplication(application_id, { refresh: true }));
            }
            if (!isIpAllowed(clientIp, allowedIps)) {
                throw new AppError(
                    allowedIps.length === 0
                        ? "Aucune adresse IP autorisée : ajoutez l'IP de votre serveur dans la whitelist de l'application"
                        : `Adresse IP non autorisée (${clientIp || "inconnue"}) : ajoutez-la dans la whitelist de l'application`,
                    403,
                    "IP_NOT_ALLOWED",
                );
            }
        }

        req.merchant = { api_key_id, application_id, workspace_id: application.workspace_id, environment };
        next();
    } catch (error) {
        next(error);
    }
}
