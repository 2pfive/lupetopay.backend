import type { NextFunction, Request, Response } from "express";
import { AppError, logger } from "@app/shared";

/** Erreur métier accompagnée d'une ressource (ex: le paiement enregistré en échec). */
export class AppErrorWithData extends AppError {
    constructor(message: string, statusCode: number, errorCode: string, public readonly data: unknown) {
        super(message, statusCode, errorCode);
    }
}

export function errorMiddleware(err: any, req: Request, res: Response, _next: NextFunction) {
    const isAppError = err instanceof AppError;
    const status = isAppError ? err.statusCode : 500;

    if (status >= 500) {
        logger.error("Unhandled error", { message: err?.message, stack: err?.stack, url: req.url });
    }

    res.status(status).json({
        success: false,
        data: err instanceof AppErrorWithData ? err.data : null,
        message: status >= 500 && !isAppError ? "Internal server error" : err.message,
        code: isAppError ? err.errorCode : "INTERNAL_ERROR",
    });
}
