import type { RequestHandler } from "express";
import { Config } from "../types";
import fs from "fs";
import path from "path";

import {
    requireAdmin,
    requireAuth,
    requirePermissions,
    requireRefreshToken,
    requireRoles
} from "../middlewares/auth.middlewares";
import { enforceClientPermissions } from "../middlewares/client-permissions";
import { LimitForgotPassword, LimitResetPassword } from "../middlewares/rate.limiter";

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
    NOTIFICATION_SERVICE_URL: process.env.NOTIFICATION_SERVICE_URL || "http://localhost:3303",
    CLIENT_URL: process.env.CLIENT_URL || "http://localhost:5173",
    // console d'administration (projet admin/)
    ADMIN_URL: process.env.ADMIN_URL || "http://localhost:5174",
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
    /**
     * Console d'administration. Chaque préfixe est listé explicitement :
     * /admin/login, /admin/refresh* et /admin/logout doivent rester accessibles sans session.
     * register et status étaient jusqu'ici ouverts à tous.
     */
    {
        path: "/api/v1/auth/admin/workspace",
        middlewares: [requireAuth, requireAdmin]
    },
    {
        path: "/api/v1/auth/admin/accounts",
        middlewares: [requireAuth, requireAdmin]
    },
    {
        path: "/api/v1/auth/admin/clients",
        middlewares: [requireAuth, requireAdmin]
    },
    {
        path: "/api/v1/auth/admin/sessions",
        middlewares: [requireAuth, requireAdmin]
    },
    {
        path: "/api/v1/auth/admin/2fa",
        middlewares: [requireAuth, requireAdmin]
    },
    {
        path: "/api/v1/auth/admin/roles",
        middlewares: [requireAuth, requireAdmin]
    },
    {
        path: "/api/v1/auth/admin/permissions",
        middlewares: [requireAuth, requireAdmin]
    },
    {
        path: "/api/v1/auth/admin/security-logs",
        middlewares: [requireAuth, requireAdmin]
    },
    {
        path: "/api/v1/auth/admin/client-logs",
        middlewares: [requireAuth, requireAdmin]
    },
    {
        path: "/api/v1/auth/admin/event-logs",
        middlewares: [requireAuth, requireAdmin]
    },
    {
        path: "/api/v1/auth/admin/register",
        middlewares: [requireAuth, requireAdmin]
    },
    {
        path: "/api/v1/auth/admin/status",
        middlewares: [requireAuth, requireAdmin]
    },
    {
        path: "/api/v1/auth/client/me",
        middlewares: [requireAuth]
    },

    /**
     * Sécurité du compte marchand : 2FA, sessions, rôles. L'autorisation fine
     * (propriétaire du workspace, mot de passe + code pour désactiver la 2FA) est
     * vérifiée par l'auth-service.
     */
    {
        path: "/api/v1/auth/client/security",
        middlewares: [requireAuth]
    },
    {
        path: "/api/v1/auth/client/2fa",
        middlewares: [requireAuth]
    },
    {
        path: "/api/v1/auth/client/sessions",
        middlewares: [requireAuth]
    },
    /**
     * Notifications du tableau de bord : gérées par le notification-service, qui reçoit l'identité
     * de la session dans x-user-data (d'où requireAuth).
     */
    {
        path: "/api/v1/notification/client",
        middlewares: [requireAuth]
    },
    {
        path: "/api/v1/auth/client/roles",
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
     * TOKEN DE PAIEMENT : /api/v1/auth/api-keys/token (et l'ancien alias /verify) est volontairement
     * public. Il est appelé par le serveur du marchand avec sa paire key/secret ; la clé API est
     * vérifiée par l'auth-service, qui renvoie le token RS256 attendu par le payment-service.
     * Aucun middleware de session ne doit donc être ajouté ici.
     */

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
        path: "/api/v1/auth/client/workspaces",
        middlewares: [
            requireAuth
        ]
    },
    // mot de passe oublié : routes publiques (sans session), limitées par IP
    {
        path: "/api/v1/auth/forgot-password",
        middlewares: [LimitForgotPassword as unknown as RequestHandler]
    },
    {
        path: "/api/v1/auth/reset-password",
        middlewares: [LimitResetPassword as unknown as RequestHandler]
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
     * marchands avec un token de clé API (RS256, émis par /auth/api-keys/token),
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
    {
        // vue d'ensemble de la plateforme : console d'administration uniquement
        path: "/api/v1/payment/admin",
        middlewares: [requireAuth, requireAdmin]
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
     * Revue KYC (console d'administration) : en plus du contrôle fait par le
     * partner-service, on refuse au gateway tout compte non administrateur.
     * requireAuth est déjà appliqué par la règle « /api/v1/partners » ci-dessus.
     */
    {
        path: "/api/v1/partners/admin",
        middlewares: [requireAdmin]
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
    },

    /**
     * Permissions des comptes marchands (cf. client-permissions.ts). En dernier :
     * les règles requireAuth ci-dessus ont déjà renseigné req.user.
     */
    {
        path: "/api/v1",
        middlewares: [enforceClientPermissions]
    }
];