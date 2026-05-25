import { Application, RequestHandler } from "express";
import { createProxyMiddleware, Options } from "http-proxy-middleware";

import { config } from ".";
import logger from "./logger";

import { ServiceConfig } from "../types";

import {
    requireAuth,
    requireRoles
} from "../middlewares/auth.middlewares";

/**
 * Middlewares appliqués
 * sur certaines routes.
 */
export const routeMiddlewares = [

    /**
     * Protection lecture partenaires
     */
    {
        path: "/api/v1/partners",
        middlewares: [
            requireAuth,
            requireRoles("super_admin")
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

/**
 * Classe responsable de la configuration
 * et de l’enregistrement des proxies des micro-services.
 */
class ServiceProxy {

    /**
     * Liste des micro-services disponibles
     * et leurs configurations respectives.
     */
    private static readonly serviceConfigs: ServiceConfig[] = [

        /**
         * AUTH SERVICE
         */
        {
            path: "/api/v1/auth",

            url: config.AUTH_SERVICE_URL,

            pathRewrite: {
                "^/api/v1/auth": ""
            },

            name: "auth-service",

            timeout: 5000
        },

        /**
         * PAYMENT SERVICE
         */
        {
            path: "/api/v1/payment",

            url: config.PAYMENT_SERVICE_URL,

            pathRewrite: {
                "^/api/v1/payment": ""
            },

            name: "payment-service",

            timeout: 15000
        },
        {
            path: '/api/v1/app-merchant',
            url: config.APP_MERCHANT_SERVICE_URL,
            pathRewrite: { "^/api/v1/app-merchant": "" },
            name: "app-merchant-service",
            timeout: 15000
        },
        /**
         * PARTNER SERVICE
         */
        {
            path: "/api/v1/partners",

            url: config.PARTNER_SERVICE_URL,

            pathRewrite: {
                "^/api/v1/partners": ""
            },

            name: "partner-service",

            timeout: 10000
        }
    ];

    /**
     * Génère les options du proxy
     * pour un micro-service donné.
     */
    private static createProxyOptions(
        service: ServiceConfig
    ): Options {

        return {

            target: service.url,

            changeOrigin: true,

            pathRewrite: service.pathRewrite,

            timeout: service.timeout ?? config.DEFAULT_TIMEOUT,

            preserveHeaderKeyCase: true,

            proxyTimeout: 10000,

            secure: false,

            onProxyReq: (proxyReq, req: any) => {

                logger.info("proxy_request", {
                    service: service.name,
                    method: req.method,
                    url: req.url
                });

                /**
                 * Transmission infos utilisateur
                 * vers micro-services.
                 */
                if (req.user) {
                    proxyReq.setHeader(
                        "x-user-data",
                        JSON.stringify(req.user)
                    );
                }
            },

            onError: (err: any, _req, res: any) => {
                logger.error(`[${service.name}] Proxy error: ${JSON.stringify(err.code)}`);

                logger.error(
                    `[${service.name}] Proxy error: ${err.message}`
                );

                return res.status(502).json({
                    error: "Bad Gateway",
                    service: service.name
                });
            }
        };
    }

    /**
     * Enregistre tous les proxies
     * dans Express.
     */
    public static setupProxy(
        app: Application
    ): void {

        ServiceProxy.serviceConfigs.forEach((service) => {

            /**
             * Création options proxy
             */
            const proxyOptions =
                ServiceProxy.createProxyOptions(service);

            /**
             * Création middleware proxy
             */
            const middleware: RequestHandler =
                createProxyMiddleware(proxyOptions);

            /**
             * Association proxy + route
             */
            app.use(
                service.path,
                middleware
            );

            /**
             * Logs
             */
            logger.info("proxy_registered", {
                service: service.name,
                path: service.path,
                target: service.url
            });
        });
    }
}

/**
 * Initialisation proxies.
 */
export const proxyServices = (
    app: Application
): void => {

    ServiceProxy.setupProxy(app);
};


export const registerRouteMiddlewares = (app: Application) => {

    routeMiddlewares.forEach(route => {

        app.use(
            route.path,
            ...route.middlewares
        );
    });
};