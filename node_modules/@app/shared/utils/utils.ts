import type { ApiResponse } from "../types/index.js";
import { Request, Response, NextFunction } from "express";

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