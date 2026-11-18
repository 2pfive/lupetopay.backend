import { Config } from "../types";
import fs from "fs";
import path from "path";

import {
    requireAuth,
    requirePermissions,
    requireRefreshToken,
    requireRoles
} from "../middlewares/auth.middlewares";

const PUBLIC_KEY = fs.readFileSync(
    path.join(
        process.cwd(),
        "keys/admin_lupeto_pay_key_public.pem"
    ),
    'utf-8'
);

export const config: Config = {
    SERVICE_NAME: require("../../package.json").name,
    PORT: Number(process.env.PORT) || 3000,
    DEFAULT_TIMEOUT: Number(process.env.DEFAULT_TIMEOUT || 30000),
    AUTH_JWT_SECRET: process.env.AUTH_JWT_SECRET || "default-gateway-key",
    GATEWAY_JWT_SECRET: process.env.GATEWAY_JWT_SECRET || "",
    GATEWAY_JWT_EXPIRES_IN: process.env.GATEWAY_JWT_EXPIRES_IN || "1m",
    INTERNAL_SERVICE_SECRET:process.env.INTERNAL_SERVICE_SECRET || "",
    LOG_LEVEL: process.env.LOG_LEVEL || "info",
    AUTH_SERVICE_URL: process.env.AUTH_SERVICE_URL || "http://localhost:3300",
    PAYMENT_SERVICE_URL: process.env.PAYMENT_SERVICE_URL || "http://localhost:3301",
    APP_MERCHANT_SERVICE_URL: process.env.APP_MERCHANT_SERVICE_URL || "http://localhost:3302",
    PARTNER_SERVICE_URL: process.env.PARTNER_SERVICE_URL || "http://localhost:3400",
    NOTIFICATION_SERVICE_URL:process.env.NOTIFICATION_SERVICE_URL || "http:localhost:3303",
    CLIENT_URL: process.env.CLIENT_URL || "http://localhost:5173",
    PUBLIC_KEY
};

export const routeMiddlewares = [

    /**
     * AUTH
     */
    {
        path: "/api/v1/auth/admin/refresh",
        middlewares: [requireRefreshToken]
    },

    {
        path: "/api/v1/auth/admin/refresh-access",
        middlewares: [requireRefreshToken]
    },

    {
        path: "/api/v1/auth/admin/me",
        middlewares: [requireAuth]
    },
    {
        path: "/api/v1/auth/client/me",
        middlewares: [requireAuth]
    },
    {
        path: "/api/v1/auth/admins",
        middlewares: [
            requireAuth
        ]
    },

    {
        path: "/api/v1/auth/client/status",
        middlewares: [
            requireAuth,
            requirePermissions("client:update")
        ]
    },

    /**
     * 
     * WORKSPACE
     */
    {
        path: "/api/v1/auth/client/workspace",
        middlewares: [
            requireAuth
        ]
    },
    {
        path: "/api/v1/auth/client/workspace/:workspace_id",
        middlewares: [
            requireAuth,
            requirePermissions("workspace:read_one", "workspace_member:read")
        ]
    },
    {
        path: "/api/v1/auth/client/workspace/member",
        middlewares: [
            requireAuth,
            requirePermissions("workspace:read_one", "workspace_member:add")
        ]
    }
    ,
    {
        path: "/api/v1/auth/client/workspace/:workspace_id/member/account_id",
        middlewares: [
            requireAuth,
            requirePermissions("workspace:read_one", "workspace_member:delete")
        ]
    },

    /**
    * 
    * RESET PSWD
    * 
    */
    {
        path: "/api/v1/auth/change-password",
        middlewares: [
            requireAuth
        ]
    },

    {
        path: "/api/v1/auth/reset-passwords",
        middlewares: [
            requireAuth
        ]
    },

    {
        path: "/api/v1/auth/force-change-password",
        middlewares: [
            requireAuth
        ]
    },

    /**
     * PAYMENT
     *
     * Pas de requireAuth ici : l'API paiement est appelée par les serveurs des
     * marchands avec un token de clé API (RS256, émis par /auth/api-keys/verify),
     * que le payment-service vérifie lui-même. requireAuth n'accepte que les
     * sessions du dashboard et rejetterait ces tokens.
     *
     * Exception : les routes /dashboard, consultées depuis le dashboard avec la
     * session utilisateur (x-user-data transmis au payment-service).
     */
    {
        path: "/api/v1/payment/dashboard",
        middlewares: [requireAuth]
    },

    /**
     * APPLICATION MARCHANDE
     *
     * Le gateway ne transmet le header `x-user-data` aux micro-services
     * que si `req.user` est défini. Toutes les routes applications doivent
     * donc passer par requireAuth, sinon app-merchant-service répond 401
     * au moment de construire le contexte d'audit.
    */
    {
        path: "/api/v1/applications",
        middlewares: [requireAuth]
    },
    {
        path: "/api/v1/applications/all",
        middlewares: [
            requirePermissions("app:read")
        ]
    },
    /**
    * Protection lecture partenaires
    */
    {
        path: "/api/v1/partners",
        middlewares: [
            requireAuth
        ]
    },

    /**
     * Protection modification statut partenaire
     */
    {
        path: "/api/v1/partners/:id/status",
        middlewares: [
            requireAuth,
            requireRoles("super_admin")
        ]
    }
];