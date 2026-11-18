import crypto from "crypto";
import type { NextFunction, Request, Response } from "express";
import { AppError, logger } from "@app/shared";
import { config } from "./config/config";

function safeEqual(a: string, b: string) {
    const bufferA = Buffer.from(a);
    const bufferB = Buffer.from(b);
    return bufferA.length === bufferB.length && crypto.timingSafeEqual(bufferA, bufferB);
}

/**
 * Routes réservées aux autres micro-services (payment-service) :
 * jamais exposées au navigateur ni aux marchands.
 */
export function requireInternalService(req: Request, _res: Response, next: NextFunction) {
    const secret = req.headers["x-service-secret"];
    if (typeof secret !== "string" || !safeEqual(secret, config.internal_service_secret)) {
        return next(new AppError("Appel interne non autorisé", 403, "FORBIDDEN"));
    }
    next();
}

export function errorMiddleware(err: any, req: Request, res: Response, _next: NextFunction) {
    const status = err instanceof AppError ? err.statusCode : 500;
    if (status >= 500) {
        logger.error("Unhandled error", { message: err?.message, stack: err?.stack, url: req.url });
    }
    res.status(status).json({
        success: false,
        data: null,
        message: status >= 500 ? "Internal server error" : err.message,
        code: err instanceof AppError ? err.errorCode : "INTERNAL_ERROR",
    });
}
