import dotenv from "dotenv"

dotenv.config()

import express, { Request, NextFunction, Response, RequestHandler } from "express"
import helmet from "helmet"
import cors from "cors"

import { config } from "./config"
import logger from "./config/logger"
import { proxyServices, registerRouteMiddlewares } from "./config/services"
import cookieParser from "cookie-parser"


const app = express()

// Derrière un load balancer, TRUST_PROXY (nombre de proxys, ou « true ») permet de lire la vraie IP cliente.
if (process.env.TRUST_PROXY) {
    const hops = Number(process.env.TRUST_PROXY)
    app.set("trust proxy", Number.isNaN(hops) ? process.env.TRUST_PROXY === "true" : hops)
}


app.use(helmet())
// Seule autorité CORS : les en-têtes CORS des services sont retirés au proxy
// (cf. services.ts), sinon ils écraseraient ceux-ci.
const allowedOrigins = [config.CLIENT_URL, config.ADMIN_URL].filter(Boolean) as string[]

app.use(cors({
    origin: allowedOrigins,
    credentials: true,
}))
// app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser() as unknown as RequestHandler);

// logging des requêtes
app.use((req: Request, _res: Response, next: NextFunction) => {
    logger.debug("incoming_request", {
        method: req.method,
        url: req.url,
        ip: req.ip
    });
    next()
})

// Health check endpoint
app.get('/health', (_req: Request, res: Response) => {
    res.status(200).json({ status: 'ok' })
})


//application des middlewares
registerRouteMiddlewares(app)


// services routes
proxyServices(app)

// 404 handler (routes inexistantes, ressouces introuvables)
app.use((req: Request, res: Response) => {
    logger.warn(`Resource not found: ${req.method} ${req.url}`)
    res.status(404).json({
        message: 'resource not found'
    })
})

app.use((req, _res, next) => {
    if (req.originalUrl.startsWith("/api/v1/")) {
        delete req.body; // important
    }
    next();
});

app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    logger.error('Unhandled error', {
        message: err.message,
        stack: err.stack
    });

    // erreur métier (AppError)
    if (err.statusCode) {
        return res.status(err.statusCode).json({
            success: false,
            message: err.message
        });
    }

    // erreur inconnue (bug serveur)
    return res.status(500).json({
        success: false,
        message: 'Internal server error'
    });
});

const server = app.listen(config.PORT, () => {

    logger.info("server_started", {
        service: config.SERVICE_NAME,
        port: config.PORT
    });
});

/**
 * Gestion des erreurs serveur
 */
server.on("error", (error) => {

    logger.error("server_start_error", {
        error
    });

    process.exit(1);
});