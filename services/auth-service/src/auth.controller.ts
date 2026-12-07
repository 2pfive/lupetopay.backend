import { Request, Response, CookieOptions } from "express";
import { AuthService } from "./auth.services";
import { CreateUserDTO, CreateWorkspaceDTO } from "./types";
import { AppError, createApiResponse } from "@app/shared"
import { handleApiResponseError, logger } from "./lib/helper";
import { WorkspaceInvitaion } from "./workspace";
import { SECURITY_ACTIONS, recordSecurityEvent } from "./admin-management/security-log";
import { assertPermission } from "./admin-management/admin-management.service";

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
            // route historique, conservée : mêmes règles que POST /admin/accounts
            assertPermission(req.user, "admin:create");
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
            logger.error(JSON.stringify(error))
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

            let result;
            try {
                result = await AuthService.loginAdmin(email, password);
            } catch (loginError) {
                // échec tracé avec l'email tenté, sans jamais le mot de passe
                await recordSecurityEvent(req, {
                    action: SECURITY_ACTIONS.ADMIN_LOGIN_FAILED,
                    account_type: "admin",
                    details: { email: typeof email === "string" ? email.slice(0, 120) : null, reason: (loginError as Error).message },
                });
                throw loginError;
            }

            await recordSecurityEvent(req, {
                action: SECURITY_ACTIONS.ADMIN_LOGIN_SUCCESS,
                account_id: result.user.id,
                account_type: "admin",
                details: { email: result.user.email },
            });

            AuthControllers.setCookie(res, "ACCESS_TOKEN", result.tokens.access)
            AuthControllers.setCookie(res, "REFRESH_TOKEN", result.tokens.refresh, { maxAge: 2 * 86400000 })

            return res.status(200).json(
                createApiResponse(
                    true,
                    result,
                    "Connexion réussie"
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
            handleApiResponseError(error, res);
        }
    }

    async refreshAccessTokenController(req: Request, res: Response) {
        try {
            const refreshToken = req.cookies?.REFRESH_TOKEN;
            const { account_id, account_type } = req.body

            if (!refreshToken) {
                throw new AppError("refresh token manquant", 401);
            }
            const result = await AuthService.refreshAccessToken(account_id, refreshToken, account_type || "client")
            AuthControllers.setCookie(res, "ACCESS_TOKEN", result.tokens.access)
            res.status(202).json(createApiResponse(true, "Token d'accès rafraîchi avec succès"))
        } catch (error: any) {
            console.log("erreur access token",error);
            
            handleApiResponseError(error, res);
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
            if (!req.body) throw new AppError("invalid request's body", 400)

            const { email, password } = req.body;

            if (!email || !password)
                throw new AppError("identifiants de connexion requis", 400)

            const result = await AuthService.loginClient(email, password);

            AuthControllers.setCookie(res, "ACCESS_TOKEN", result.tokens.access);
            AuthControllers.setCookie(
                res,
                "REFRESH_TOKEN",
                result.tokens.refresh,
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
            // console.log("erreur",error);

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

    async loginWithGoogleController(req: Request, res: Response) {
        try {
            const { id_token } = req.body;

            if (!id_token) {
                throw new AppError("id_token requis", 400);
            }

            const result = await AuthService.loginWithGoogle(id_token);

            AuthControllers.setCookie(res, "ACCESS_TOKEN", result.tokens.access);
            AuthControllers.setCookie(
                res,
                "REFRESH_TOKEN",
                result.tokens.refresh,
                { maxAge: 2 * 86400000 }
            );

            return res.status(200).json(
                createApiResponse(
                    true,
                    result,
                    "Connexion Google réussie"
                )
            );

        } catch (error: any) {
            handleApiResponseError(error, res);
        }
    }

    async updateAdminStatusController(req: Request, res: Response) {
        try {
            assertPermission(req.user, "admin:update");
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
            // console.log("req user",req.user);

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

    async getCurrentUser(req: Request, res: Response) {
        try {
            if (!req.user) {
                throw new AppError("Non authentifié", 401);
            }

            const result = await AuthService.getCurrentUser(req.user.account_id, req.user.account_type)
            return res.status(200).json(createApiResponse(true, result, "données de session récupérées avec succès"))

        } catch (error: any) {
            handleApiResponseError(error, res)
        }
    }

    async createWorkspace(req: Request, res: Response) {
        try {
            if (!req.user) {
                throw new AppError("Non authentifié", 401);
            }
            const { name } = req.body
            const payload = { onwer_id: req.user.account_id, name } as CreateWorkspaceDTO
            const result = await AuthService.createWorkspace(payload)
            res.status(201).json(createApiResponse(true, result, "workspace créé avec succès"))
        } catch (error: any) {
            handleApiResponseError(error, res)
        }
    }

    async createWorkspaceWithMembers(req: Request, res: Response) {
        try {
            if (!req.user) {
                throw new AppError("Non authentifié", 401);
            }

            const { name, members } = req.body;
            const result = await WorkspaceInvitaion.createWorkspaceWithMembers({
                name,
                members,
                owner_id: req.user.account_id,
            });

            return res.status(201).json(
                createApiResponse(true, result, "Workspace créé et invitations envoyées avec succès"),
            );
        } catch (error: any) {
            handleApiResponseError(error, res);
        }
    }

    async addUserToWorkspace(req: Request, res: Response) {
        try {
            if (!req.user) {
                throw new AppError("Non authentifié", 401);
            }

            const { workspace_id, account_id } = req.body;

            if (!workspace_id || !account_id) {
                throw new AppError("workspaceId et accountId requis", 400);
            }

            const result = await AuthService.addUserToWorkspace(workspace_id, account_id);

            res.status(201).json(
                createApiResponse(true, result, "Utilisateur ajouté au workspace avec succès")
            );
        } catch (error: any) {
            handleApiResponseError(error, res);
        }
    }

    async getWorkspaceById(req: Request, res: Response) {
        try {
            if (!req.user) {
                throw new AppError("Non authentifié", 401);
            }

            const { workspace_id } = req.params;

            if (!workspace_id) {
                throw new AppError("workspaceId requis", 400);
            }

            const result = await AuthService.getWorkspaceById(workspace_id as string);

            res.status(200).json(
                createApiResponse(true, result, "Workspace récupéré avec succès")
            );
        } catch (error: any) {
            handleApiResponseError(error, res);
        }
    }

    async getWorkspaceInvitations(req: Request, res: Response) {
        try {
            if (!req.user) {
                throw new AppError("Non authentifié", 401);
            }

            const { workspace_id } = req.params;
            const result = await WorkspaceInvitaion.getWorkspaceInvitations(
                workspace_id as string,
                req.user.account_id,
            );

            return res.status(200).json(
                createApiResponse(true, result, "Invitations du workspace récupérées avec succès"),
            );
        } catch (error: any) {
            handleApiResponseError(error, res);
        }
    }

    async getWorkspaceByOwnerId(req: Request, res: Response) {
        try {
            if (!req.user) {
                throw new AppError("Non authentifié", 401);
            }

            const { account_id } = req.params;

            if (!account_id) {
                throw new AppError("accountId requis", 400);
            }

            const result = await AuthService.getWorkspaceByOwnerId(account_id as string);

            res.status(200).json(
                createApiResponse(true, result, "Workspace récupéré avec succès")
            );
        } catch (error: any) {
            handleApiResponseError(error, res);
        }
    }

    async getAllWorkspaces(req: Request, res: Response) {
        try {
            if (!req.user) {
                throw new AppError("Non authentifié", 401);
            }

            const result = await AuthService.getAllWorkspaces();

            res.status(200).json(
                createApiResponse(true, result, "Liste des workspaces récupérée avec succès")
            );
        } catch (error: any) {
            handleApiResponseError(error, res);
        }
    }

    async removeUserFromWorkspace(req: Request, res: Response) {
        try {
            if (!req.user) {
                throw new AppError("Non authentifié", 401);
            }

            const { workspace_id, account_id } = req.params;

            if (!workspace_id || !account_id) {
                throw new AppError("workspaceId et accountId requis", 400);
            }

            const result = await AuthService.removeUserFromWorkspace(
                workspace_id as string,
                account_id as string,
                req.user.account_id
            );

            res.status(200).json(
                createApiResponse(true, result, "Membre retiré du workspace avec succès")
            );
        } catch (error: any) {
            handleApiResponseError(error, res);
        }
    }

    async deleteWorkspace(req: Request, res: Response) {
        try {
            if (!req.user) {
                throw new AppError("Non authentifié", 401);
            }

            const { workspaceId } = req.params;

            if (!workspaceId) {
                throw new AppError("workspaceId requis", 400);
            }

            const result = await AuthService.deleteWorkspace(workspaceId as string);

            res.status(200).json(
                createApiResponse(true, result, "Workspace supprimé avec succès")
            );
        } catch (error: any) {
            handleApiResponseError(error, res);
        }
    }


    async clientExistsController(req: Request, res: Response) {
        try {
            const { account_id } = req.params;

            if (!account_id) {
                throw new AppError("accountId requis", 400);
            }

            const exists = await AuthService.clientExists(account_id as string);

            return res.status(200).json(
                createApiResponse(
                    true,
                    { exists, account_id },
                    exists ? "Client trouvé" : "Client non trouvé"
                )
            );

        } catch (error: any) {
            handleApiResponseError(error, res);
        }
    }

    async inviteMemberToWorkspace(req:Request, res:Response){
        try {
            if (!req.user) {
                throw new AppError("Non authentifié", 401);
            }

            // L'inviteur est toujours l'utilisateur connecté, jamais une valeur du body.
            const {email,workspace_id,role}=req.body
            const payload={email,workspace_id,role,inviter_id:req.user.account_id}
            const result=await WorkspaceInvitaion.createInvitation(payload)

            return res.status(201).json(createApiResponse(
                true,
                result,
                "Invitation créée avec succès"
            ))

        } catch (error) {
            handleApiResponseError(error, res);
        }
    }

    async cancelWorkspaceInvitation(req: Request, res: Response) {
        try {
            if (!req.user) {
                throw new AppError("Non authentifié", 401);
            }

            const { workspace_id, invitation_id } = req.params;
            const result = await WorkspaceInvitaion.cancelInvitation(
                workspace_id as string,
                invitation_id as string,
                req.user.account_id,
            );

            return res.status(200).json(createApiResponse(true, result, "Invitation annulée"));
        } catch (error) {
            handleApiResponseError(error, res);
        }
    }

    // Routes publiques : le token reçu par email fait office d'authentification.
    async getInvitationPreview(req: Request, res: Response) {
        try {
            const result = await WorkspaceInvitaion.getInvitationPreview(req.params.token as string);
            return res.status(200).json(createApiResponse(true, result, "Invitation récupérée"));
        } catch (error) {
            handleApiResponseError(error, res);
        }
    }

    async acceptInvitation(req: Request, res: Response) {
        try {
            const { firstname, lastname, telephone, password } = req.body ?? {};
            const result = await WorkspaceInvitaion.acceptInvitation(req.params.token as string, {
                firstname, lastname, telephone, password,
            });
            return res.status(200).json(createApiResponse(true, result, "Invitation acceptée"));
        } catch (error) {
            handleApiResponseError(error, res);
        }
    }

    async declineInvitation(req: Request, res: Response) {
        try {
            const result = await WorkspaceInvitaion.declineInvitation(req.params.token as string);
            return res.status(200).json(createApiResponse(true, result, "Invitation refusée"));
        } catch (error) {
            handleApiResponseError(error, res);
        }
    }

    /**
     * Déconnexion : révoque le refresh token présenté et efface les cookies
     * httpOnly (le navigateur ne peut pas les supprimer lui-même).
     */
    async logoutController(req: Request, res: Response) {
        try {
            const refreshToken = req.cookies?.REFRESH_TOKEN;

            if (refreshToken) {
                const account = await AuthService.revokeRefreshToken(refreshToken);
                // seules les déconnexions admin alimentent le journal de sécurité de la console
                if (account?.account_type === "admin") {
                    await recordSecurityEvent(req, { action: SECURITY_ACTIONS.LOGOUT, account_id: account.account_id, account_type: "admin" });
                }
            }

            const cookieOptions: CookieOptions = { httpOnly: true, secure: true, sameSite: "none" };
            res.clearCookie("ACCESS_TOKEN", cookieOptions);
            res.clearCookie("REFRESH_TOKEN", cookieOptions);

            return res.status(200).json(createApiResponse(true, null, "Déconnexion réussie"));
        } catch (error) {
            handleApiResponseError(error, res);
        }
    }
}
