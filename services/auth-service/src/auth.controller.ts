import { Request, Response, CookieOptions } from "express";
import { AuthService } from "./auth.services";
import { CreateUserDTO } from "./types";
import { AppError, createApiResponse } from "@app/shared";
import { logger } from "./lib/helper";

export class AuthControllers {

    static setCookie(
        res: Response,
        name: string,
        value: any,
        options: CookieOptions = {}
    ) {

        const defaultOptions: CookieOptions = {
            httpOnly: true,
            maxAge: options.maxAge || 86400000,
            secure: true,
            sameSite: "none"
        };

        res.cookie(name, value, {
            ...defaultOptions,
            ...options
        });
    }

    // =========================
    // CREATE ADMIN
    // =========================

    static async createAdminController(
        req: Request,
        res: Response
    ) {

        try {

            const {
                firstname,
                lastname,
                password,
                email,
                telephone,
                role
            } = req.body;

            const adminDto: CreateUserDTO = {
                firstname,
                lastname,
                password,
                email,
                telephone,
                role
            };

            const result = await AuthService.createAdmin(adminDto);

            return res.status(201).json(
                createApiResponse(
                    true,
                    result,
                    "Admin créé avec succès"
                )
            );

        } catch (error: any) {

            logger.error(JSON.stringify(error));

            if (error instanceof AppError) {

                return res.status(error.statusCode).json(
                    createApiResponse(
                        false,
                        null,
                        error.message,
                        undefined,
                        error.name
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
    }

    // =========================
    // LOGIN ADMIN
    // =========================

    static async loginController(
        req: Request,
        res: Response
    ) {

        try {

            const { email, password } = req.body;

            const result = await AuthService.loginAdmin(
                email,
                password
            );

            AuthControllers.setCookie(
                res,
                "ACCESS_TOKEN",
                result.tokens.access
            );

            AuthControllers.setCookie(
                res,
                "REFRESH_TOKEN",
                result.tokens.token,
                {
                    maxAge: 2 * 86400000
                }
            );

            return res.status(200).json(
                createApiResponse(
                    true,
                    result,
                    "Connexion réussie"
                )
            );

        } catch (error: any) {

            logger.error(JSON.stringify(error));

            if (error instanceof AppError) {

                return res.status(error.statusCode).json(
                    createApiResponse(
                        false,
                        null,
                        error.message,
                        undefined,
                        error.name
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
    }

    // =========================
    // REFRESH TOKEN
    // =========================

    static async refreshTokenController(
        req: Request,
        res: Response
    ) {

        return res.status(200).json({
            success: true,
            message: "Refresh token route working"
        });
    }

    // =========================
    // REFRESH ACCESS TOKEN
    // =========================

    static async refreshAccessTokenController(
        req: Request,
        res: Response
    ) {

        return res.status(200).json({
            success: true,
            message: "Refresh access token route working"
        });
    }

    // =========================
    // UPDATE ADMIN STATUS
    // =========================

    static async updateAdminStatusController(
        req: Request,
        res: Response
    ) {

        return res.status(200).json({
            success: true,
            message: "Update admin status route working"
        });
    }

    // =========================
    // CREATE CLIENT
    // =========================

    static async createClientController(
        req: Request,
        res: Response
    ) {

        return res.status(201).json({
            success: true,
            message: "Create client route working"
        });
    }

    // =========================
    // LOGIN CLIENT
    // =========================

    static async loginClientController(
        req: Request,
        res: Response
    ) {

        return res.status(200).json({
            success: true,
            message: "Login client route working"
        });
    }

    // =========================
    // UPDATE CLIENT STATUS
    // =========================

    static async updateClientStatusController(
        req: Request,
        res: Response
    ) {

        return res.status(200).json({
            success: true,
            message: "Update client status route working"
        });
    }

<<<<<<< HEAD
    async changePasswordController(req: Request, res: Response) {
        try {
            const { oldPassword, newPassword } = req.body;
            // console.log("req user",req.user);
            
            if (!req.user) {
                throw new AppError("Non authentifié", 401);
            }
=======
    // =========================
    // CHANGE PASSWORD
    // =========================
>>>>>>> 5b69216146d88848b6e84c1d1d52ca18f58e5498

    static async changePasswordController(
        req: Request,
        res: Response
    ) {

        return res.status(200).json({
            success: true,
            message: "Change password route working"
        });
    }

    // =========================
    // RESET PASSWORD
    // =========================

    static async resetPasswordController(
        req: Request,
        res: Response
    ) {

        return res.status(200).json({
            success: true,
            message: "Reset password route working"
        });
    }

    // =========================
    // FORCE CHANGE TEMP PASSWORD
    // =========================

    static async forceChangeTemporaryPasswordController(
        req: Request,
        res: Response
    ) {

        return res.status(200).json({
            success: true,
            message: "Force change temporary password route working"
        });
    }
}