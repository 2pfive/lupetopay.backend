import { Application, RequestHandler } from "express";
import { createProxyMiddleware } from "http-proxy-middleware";
import type { Options } from "http-proxy-middleware";

import logger from "./logger";
import { routeMiddlewares } from ".";
import { config } from ".";
import { ServiceConfig } from "../types";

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
            path: '/api/v1/applications',
            url: config.APP_MERCHANT_SERVICE_URL,
            pathRewrite: { "^/api/v1/applications": "" },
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
        },
        {
            path: "/api/v1/notification",
            url: config.NOTIFICATION_SERVICE_URL,
            pathRewrite: {
                "^/api/v1/notification": ""
            },
            name: "notification-service"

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

                /**
                 * Adresse du client telle que vue par le gateway. Toujours écrasée : une valeur
                 * envoyée par le client ne doit jamais atteindre la vérification de whitelist.
                 */
                proxyReq.setHeader("x-client-ip", req.ip ?? req.socket?.remoteAddress ?? "");
            },

            /**
             * Le gateway est la seule autorité CORS. Les services posent leurs
             * propres en-têtes (origine unique, voire « * ») qui, relayés tels
             * quels, écraseraient ceux du gateway et bloqueraient les autres
             * interfaces (console d'administration).
             */
            onProxyRes: (proxyRes) => {
                for (const header of Object.keys(proxyRes.headers)) {
                    if (header.startsWith("access-control-")) delete proxyRes.headers[header];
                }
            },

            onError: (err: any, _req, res: any) => {
                logger.error(`[${service.name}] Proxy error: ${JSON.stringify(err.code)}`);

                logger.error(
                    `[${service.name}] Proxy error: ${err.message}`
                );

                return res.status(502).json({
                    error: "Bad Gateway",
                    message: "Le serveur n'a pas pu traiter votre requête. Veuillez réessayer plus tard.",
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