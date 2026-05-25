import { Config } from "../types";
import fs from "fs";
import path from "path";

import {
    requireAuth,
    requirePermissions,
    requireRefreshToken
} from "../middlewares/auth.middlewares";

const PUBLIC_KEY = fs.readFileSync(
    path.join(
        process.cwd(),
        "keys/admin_lupeto_pay_key_public.pem"
    ),
    "utf8"
);

export const config: Config = {
    SERVICE_NAME: require("../../package.json").name,
    PORT: Number(process.env.PORT) || 3000,
    DEFAULT_TIMEOUT: Number( process.env.DEFAULT_TIMEOUT || "30000"  ),
    AUTH_JWT_SECRET: process.env.AUTH_JWT_SECRET || "default-gateway-key",
    GATEWAY_JWT_SECRET: process.env.GATEWAY_JWT_SECRET || "",
    GATEWAY_JWT_EXPIRES_IN: process.env.GATEWAY_JWT_EXPIRES_IN || "1m",
    LOG_LEVEL: process.env.LOG_LEVEL || "info",
    AUTH_SERVICE_URL: process.env.AUTH_SERVICE_URL ||"http://localhost:3300",
    PAYMENT_SERVICE_URL: process.env.PAYMENT_SERVICE_URL ||"http://localhost:3301",
    PARTNER_SERVICE_URL: process.env.PARTNER_SERVICE_URL || "http://localhost:3400",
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
        path: "/api/v1/auth/me",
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
     */
    {
        path: "/api/v1/payment/create",
        middlewares: [
            requireAuth
        ]
    },

    {
        path: "/api/v1/payment/history",
        middlewares: [requireAuth]
    },

    /**
     * APPLICATION MARCHANDE 
    */
    {
        path: "/api/v1/app-merchant/create",
        middlewares: [requireAuth]
    },

    /**
     * PARTNER
     */
    {
        path: "/api/v1/partners",
        middlewares: [
            requireAuth
        ]
    }
];