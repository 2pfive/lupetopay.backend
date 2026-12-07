import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { AppError } from "@app/shared";
import { config } from "../config";

export function requireRoles(...allowedRoles: string[]) {

    return (
        req: Request,
        _res: Response,
        next: NextFunction
    ) => {

        try {

            const user = req.user;

            if (!user) {

                throw new AppError(
                    "Non authentifié",
                    401
                );
            }

            const hasRole = user.roles.some(
                (role: string) =>
                    allowedRoles.includes(role)
            );

            if (!hasRole) {

                throw new AppError(
                    "Accès refusé",
                    403
                );
            }

            next();

        } catch (error) {

            next(error);
        }
    };
}

export function requirePermissions(
    ...allowedPermissions: string[]
) {

    return (
        req: Request,
        _res: Response,
        next: NextFunction
    ) => {

        try {

            const user = req.user;

            console.log(
                "req user permissions middleware",
                req.user
            );

            if (!user) {

                throw new AppError(
                    "Utilisateur non authentifié",
                    401
                );
            }

            const hasPermission = user.permissions.some(
                (p: any) =>
                    allowedPermissions.includes(p.code)
            );

            if (!hasPermission) {

                throw new AppError(
                    "Permission refusée",
                    403
                );
            }

            next();

        } catch (error) {

            next(error);
        }
    };
}

export const requireAuth = (
    req: Request,
    res: Response,
    next: NextFunction
) => {

    if (req.headers["x-service-secret"] === config.INTERNAL_SERVICE_SECRET) {
        req.user = {
            service: true
        } as any;

        return next();
    }

    const token =
        req.cookies["ACCESS_TOKEN"] ||
        req.headers.authorization?.split(" ")[1];

    if (!token) {

        console.log(
            "################### TOKEN INVALIDE OU MANQUANT #############"
        );

        return res.status(401).json({
            error: "Token manquant ou invalide"
        });
    }

    if (!config.PUBLIC_KEY) {
        console.log("clé publique absente ou invalide");

    }
    jwt.verify(
        token,
        config.PUBLIC_KEY,
        (err: any, decoded: any) => {

            if (err) {

                console.log("################### TOKEN INVALIDE #############");

                return res.status(401).json({
                    error: "Token invalide"
                });
            }

            req.user = decoded.payload;

            // console.log(
            //     "req user auth middleware",
            //     req.user
            // );

            next();
        }
    );
};

/**
 * Réserve une route aux comptes administrateurs.
 * Indispensable en plus de requireAuth : les tokens client et admin sont signés
 * avec la même clé, et les rôles portent des noms communs (ex. « admin »).
 * À placer après requireAuth.
 */
export const requireAdmin = (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    if ((req.user as any)?.account_type !== "admin") {
        return res.status(403).json({ error: "Accès réservé aux administrateurs" });
    }
    next();
};

export const requireRefreshToken = (
    req: Request,
    res: Response,
    next: NextFunction
) => {

    const token =
        req.cookies["REFRESH_TOKEN"] ||
        req.headers["x-refresh-token"];

    if (!token) {

        return res.status(401).json({
            error: "Refresh token manquant"
        });
    }

    req.refreshToken = token as string;

    next();
};