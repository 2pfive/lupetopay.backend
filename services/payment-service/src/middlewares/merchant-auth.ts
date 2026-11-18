import jwt from "jsonwebtoken";
import type { NextFunction, Request, Response } from "express";
import { AppError } from "@app/shared";
import { config } from "../config/config";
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

/**
 * Authentifie un appel marchand.
 * Le marchand échange sa paire key/secret contre un token (POST /auth/api-keys/verify),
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

        const application = await MerchantAppClient.getApplication(application_id);

        if (application.status && application.status !== "VALIDE") {
            throw new AppError("Application marchande suspendue ou désactivée", 403, "APPLICATION_DISABLED");
        }
        // Une clé de production n'est utilisable que si l'application est passée en production.
        if (environment === "PRODUCTION" && application.environment !== "PRODUCTION") {
            throw new AppError("L'application n'est pas en production", 403, "APPLICATION_NOT_IN_PRODUCTION");
        }

        req.merchant = { api_key_id, application_id, workspace_id: application.workspace_id, environment };
        next();
    } catch (error) {
        next(error);
    }
}
