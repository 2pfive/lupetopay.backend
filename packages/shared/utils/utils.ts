import type { ApiResponse } from "../types/index.js";
import { Request, Response, NextFunction } from "express";
import chalk from "chalk";
import crypto from "crypto"
import { AppError } from "../errorsHandlers/index";

export function createApiResponse<T>(success: boolean,
    data?: T, message?: string,
    error?: string, code?: string): ApiResponse<T> {
    return {
        success,
        data,
        message,
        error,
        code
    } as ApiResponse
}





export const extractUser = (
    req: Request,
    _res: Response,
    next: NextFunction
) => {

    const userHeader = req.headers["x-user-data"];

    if (userHeader && typeof userHeader === "string") {
        req.user = JSON.parse(userHeader);
    }

    next();
};

export const logger = {
    info: (message: string, meta?: any) => {
        console.log(
            chalk.blue(`[INFO]`) +
            ` ${chalk.gray(new Date().toISOString())} - ${message}`,
            meta || ""
        );
    },

    error: (message: string, error?: any) => {
        console.error(
            chalk.red(`[ERROR]`) +
            ` ${chalk.gray(new Date().toISOString())} - ${message}`
        );
        if (error) console.error(chalk.redBright(error));
    },

    warn: (message: string, meta?: any) => {
        console.warn(
            chalk.yellow(`[WARN]`) +
            ` ${chalk.gray(new Date().toISOString())} - ${message}`,
            meta || ""
        );
    }
};

export function generateCode(prefix = "", length = 8) {
    const randomPart = crypto
        .randomBytes(Math.ceil(length / 2))
        .toString("hex")
        .toUpperCase()
        .slice(0, length);

    return `${prefix}${randomPart}`;
}

export const handleApiResponseError = (error: any, res: Response) => {
    logger.error(JSON.stringify(error))
    if (error instanceof AppError) {

        return res.status(error.statusCode).json(
            createApiResponse(
                false,
                null,
                error.message,
                undefined,
                error.errorCode
            )
        );
    }

    return res.status(500).json(
        createApiResponse(
            false,
            null,
            "Internal server error"
        )
    );
}