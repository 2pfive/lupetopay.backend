import { Request, Response, NextFunction } from "express";
import { /*AppError,*/ logger } from "@app/shared";



export const errorMiddleware = (
    err: any,
    req: Request,
    res: Response,
    _next: NextFunction
) => {

    logger.error("Unhandled error", {
        message: err.message,
        stack: err.stack,
        url: req.url,
        method: req.method
    });

    res.status(err.statusCode || 500).json({
        success: false,
        message: err.message || "Internal server error"
    });
};

