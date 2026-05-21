import { Request, Response, CookieOptions} from "express";
import { AuthService } from "./auth.services";
import { CreateUserDTO } from "./types";
import { AppError, createApiResponse } from "@app/shared"
import { logger } from "./lib/helper";

export class AuthControllers {

    static setCookie(res: Response, name: string, value: any, options: CookieOptions = {}) {
        const defaultOptions: CookieOptions = {
            httpOnly: true,
            maxAge: options.maxAge || 86400000,
            secure: true,
            sameSite: "none"
        }
        res.cookie(name, value, { ...defaultOptions, ...options })
    }

    async createAdminController(req: Request, res: Response) {
        try {
            const {
                firstname,
                lastname,
                password,
                email,
                telephone,
                role
            } = req.body;

            // DTO construction 
            const adminDto: CreateUserDTO = {
                firstname,
                lastname,
                password,
                email,
                telephone,
                role
            };

            // call service
            const result = await AuthService.createAdmin(adminDto);

            return res.status(201).json(
                createApiResponse(
                    true,
                    result,
                    "Admin créé avec succès"
                )
            );

        } catch (error: any) {
<<<<<<< HEAD
            console.log("############## server errors ##########", error)
=======
            logger.error(JSON.stringify(error))
>>>>>>> 187ae487c9deddd59cfab3dd902af995b580ce73
            if (error instanceof AppError) return res.status(error.statusCode).json(
                createApiResponse(false,
                    null,
                    error.message,
                    undefined,
                    error.name
                )
            )

            // Lorsque l'erreur n'est pas connue (erreur serveur)
            return res.status(500).json(
                createApiResponse(
                    false,
                    null,
                    "Internal server error"
                )
            );
        }
    }

    async loginController(req: Request, res: Response) {
        try {
            const { email, password } = req.body;

            const result = await AuthService.loginAdmin(email, password);

            AuthControllers.setCookie(res, "ACCESS_TOKEN", result.tokens.access)
            AuthControllers.setCookie(res, "REFRESH_TOKEN", result.tokens.token, { maxAge: 2 * 86400000 })

            return res.status(200).json(
                createApiResponse(
                    true,
                    result,
                    "Connexion réussie"
                )
            );

        } catch (error: any) {
<<<<<<< HEAD
            console.log("############## server errors ##########", error)

=======
            logger.error(JSON.stringify(error))
>>>>>>> 187ae487c9deddd59cfab3dd902af995b580ce73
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

    async refreshTokenController(req: Request, res: Response) {
        try {
            const refreshToken = req.cookies?.REFRESH_TOKEN;
            const { account_id } = req.body
            if (!refreshToken) {
                throw new AppError("refresh token manquant", 401);
            }

            const result = await AuthService.rotateRefreshToken(account_id, refreshToken)

            // rotation cookie (important)
            AuthControllers.setCookie(
                res,
                "REFRESH_TOKEN",
                result.token,
                {
                    maxAge: 2 * 24 * 60 * 60 * 1000
                }
            );

            return res.status(200).json(
                createApiResponse(
                    true,
                    "Token rafraîchi avec succès"
                )
            );

        } catch (error: any) {
            logger.error(JSON.stringify(error))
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

    async refreshAccessTokenController(req: Request, res: Response) {
        try {
            const refreshToken = req.cookies?.REFRESH_TOKEN;
            const { account_id } = req.body

            if (!refreshToken) {
                throw new AppError("refresh token manquant", 401);
            }
            const result = await AuthService.refreshAccessToken(account_id, refreshToken)
            AuthControllers.setCookie(res, "ACCESS_TOKEN", result.tokens.access)
            res.status(200).json(createApiResponse(true, "Token d'accès rafraîchi avec succès"))
        } catch (error: any) {
            logger.error(JSON.stringify(error))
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

    async createClientController(req: Request, res: Response) {
        try {
            const {
                firstname,
                lastname,
                password,
                email,
                telephone,
                role
            } = req.body;

            // DTO construction
            const clientDto: CreateUserDTO = {
                firstname,
                lastname,
                password,
                email,
                telephone,
                role
            };

            // call service
            const result = await AuthService.createClient(clientDto);

            return res.status(201).json(
                createApiResponse(
                    true,
                    result,
                    "Client créé avec succès"
                )
            );

        } catch (error: any) {
            logger.error(JSON.stringify(error))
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

    async loginClientController(req: Request, res: Response) {
        try {
            const { email, password } = req.body;

            const result = await AuthService.loginClient(email, password);

            AuthControllers.setCookie(res, "ACCESS_TOKEN", result.tokens.access);
            AuthControllers.setCookie(
                res,
                "REFRESH_TOKEN",
                result.tokens.token,
                { maxAge: 2 * 86400000 }
            );

            return res.status(200).json(
                createApiResponse(
                    true,
                    result,
                    "Connexion client réussie"
                )
            );

        } catch (error: any) {
            logger.error(JSON.stringify(error))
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

    async updateAdminStatusController(req: Request, res: Response) {
        try {
            const { account_id, status } = req.body;

            const result = await AuthService.updateAdminStatus(account_id, status);

            return res.status(200).json(
                createApiResponse(
                    true,
                    result,
                    "Statut admin mis à jour avec succès"
                )
            );

        } catch (error: any) {
            logger.error(JSON.stringify(error))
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

    async updateClientStatusController(req: Request, res: Response) {
        try {

            const { status, account_id } = req.body;

            const result = await AuthService.updateClientStatus(account_id, status);

            return res.status(200).json(
                createApiResponse(
                    true,
                    result,
                    "Statut client mis à jour avec succès"
                )
            );

        } catch (error: any) {

            logger.error(JSON.stringify(error))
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

    async changePasswordController(req: Request, res: Response) {
        try {
            const { oldPassword, newPassword } = req.body;
            console.log("req user",req.user);
            
            if (!req.user) {
                throw new AppError("Non authentifié", 401);
            }

            const result = await AuthService.changePassword(
                req.user.account_id,
                oldPassword,
                newPassword,
                req.user.account_type
            );

            return res.status(200).json(
                createApiResponse(
                    true,
                    result,
                    "Mot de passe modifié avec succès"
                )
            );

        } catch (error: any) {
            logger.error(JSON.stringify(error))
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
                createApiResponse(false, null, "Internal server error")
            );
        }
    }

    async resetPasswordController(req: Request, res: Response) {
        try {
            const { account_id, token, newPassword, account_type } = req.body;

            const result = await AuthService.resetPasswordWithToken(
                account_id,
                token,
                newPassword,
                account_type
            );

            return res.status(200).json(
                createApiResponse(
                    true,
                    result,
                    "Mot de passe réinitialisé avec succès"
                )
            );

        } catch (error: any) {

            logger.error(JSON.stringify(error))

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
                createApiResponse(false, null, "Internal server error")
            );
        }
    }

    async forceChangeTemporaryPasswordController(req: Request, res: Response) {
        try {
            const { newPassword } = req.body;

            if (!req.user) {
                throw new AppError("Non authentifié", 401);
            }

            const result = await AuthService.forceChangeTemporaryPassword(
                req.user.account_id,
                newPassword,
                req.user.account_type
            );

            return res.status(200).json(
                createApiResponse(
                    true,
                    result,
                    "Mot de passe temporaire modifié avec succès"
                )
            );

        } catch (error: any) {

            logger.error(JSON.stringify(error))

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
                createApiResponse(false, null, "Internal server error")
            )
        }
    }

}