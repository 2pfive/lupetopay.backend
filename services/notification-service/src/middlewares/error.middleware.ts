import { NextFunction, Request, Response } from "express";
import { logger } from "../config";

export const errorMiddleware = (
    err: any,
    _req: Request,
    res: Response,
    _next: NextFunction
): void => {
    logger.error(err);

    res.status(err.status || 500).json({
        success: false,
        message: err.message || "Erreur interne du serveur",
    });
};