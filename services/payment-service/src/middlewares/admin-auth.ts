import type { NextFunction, Request, Response } from "express";
import { AppError } from "@app/shared";

/**
 * Routes de la console d'administration : le gateway vérifie la session
 * (requireAuth + requireAdmin) et transmet l'identité dans x-user-data.
 * Second contrôle ici, au cas où le service serait joint sans passer par le gateway.
 */
export function requireAdmin(req: Request, _res: Response, next: NextFunction) {
    const header = req.headers["x-user-data"];
    let accountType: unknown;
    try {
        accountType = typeof header === "string" ? JSON.parse(header)?.account_type : undefined;
    } catch {
        accountType = undefined;
    }

    if (accountType !== "admin") {
        return next(new AppError("Accès réservé aux administrateurs", 403, "FORBIDDEN"));
    }
    next();
}
