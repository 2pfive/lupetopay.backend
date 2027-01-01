import { PasswordResetService, parseAccountType } from "./security/password-reset";
import { Request, Response, CookieOptions } from "express";
import { AuthService } from "./auth.services";
import { CreateUserDTO, CreateWorkspaceDTO } from "./types";
import { AppError, createApiResponse } from "@app/shared"
import { handleApiResponseError, logger } from "./lib/helper";
import { WorkspaceInvitaion } from "./workspace";
import { SECURITY_ACTIONS, recordClientLoginFailure, recordSecurityEvent } from "./admin-management/security-log";
import { assertPermission, assertSuperAdmin } from "./admin-management/admin-management.service";
import { emailAdminStatusChanged, emailAdminCreated } from "./admin-management/admin-emails";
import { listWorkspaces } from "./admin-management/workspace-list.service";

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
            await emailAdminCreated(result, result.role?.name, !!result.temporaryPassword, req.user?.account_id);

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
                    error.errorCode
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
            const { email, password, otp } = req.body;
            const userAgent = req.headers["user-agent"];

            let result;
            try {
                result = await AuthService.loginAdmin(email, password, typeof otp === "string" ? otp : undefined, {
                    ip_address: (req.headers["x-client-ip"] as string | undefined) || req.ip,
                    user_agent: Array.isArray(userAgent) ? userAgent[0] : userAgent,
                });
            } catch (loginError) {
                // échec tracé avec l'email tenté, sans jamais le mot de passe
                await recordSecurityEvent(req, {
                    action: SECURITY_ACTIONS.ADMIN_LOGIN_FAILED,
                    account_type: "admin",
                    details: { email: typeof email === "string" ? email.slice(0, 120) : null, reason: (loginError as Error).message },
                });
                throw loginError;
            }

            // 2FA requise : mot de passe correct, aucun cookie tant que le code n'est pas fourni
            if ("two_factor_required" in result) {
                return res.status(200).json(createApiResponse(true, result, "Code de vérification requis"));
            }

            await recordSecurityEvent(req, {
                action: SECURITY_ACTIONS.ADMIN_LOGIN_SUCCESS,
                account_id: result.user.id,
                account_type: "admin",
                details: { email: result.user.email, second_factor: result.second_factor },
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
    }

    async loginClientController(req: Request, res: Response) {
        try {
            if (!req.body) throw new AppError("invalid request's body", 400)

            const { email, password, otp } = req.body;

            if (!email || !password)
                throw new AppError("identifiants de connexion requis", 400)

            const userAgent = req.headers["user-agent"]
            let result
            try {
                result = await AuthService.loginClient(email, password, typeof otp === "string" ? otp : undefined, {
                    // posé par le gateway ; req.ip serait l'adresse du gateway
                    ip_address: (req.headers["x-client-ip"] as string | undefined) || req.ip,
                    user_agent: Array.isArray(userAgent) ? userAgent[0] : userAgent
                });
            } catch (error) {
                if (error instanceof AppError && error.errorCode === "INVALID_TWO_FACTOR_CODE") {
                    await recordSecurityEvent(req, { action: SECURITY_ACTIONS.CLIENT_LOGIN_2FA_FAILED, account_type: "client", details: { email } })
                } else if (error instanceof AppError) {
                    await recordClientLoginFailure(req, email, error.message)
                }
                throw error
            }

            // 2FA requise : aucun cookie tant que le code n'est pas fourni
            if ("two_factor_required" in result) {
                return res.status(200).json(createApiResponse(true, result, "Code de vérification requis"))
            }

            await recordSecurityEvent(req, {
                action: SECURITY_ACTIONS.CLIENT_LOGIN_SUCCESS, account_id: result.user.id, account_type: "client",
                details: { second_factor: result.second_factor }
            })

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
    }

    async loginWithGoogleController(req: Request, res: Response) {
        try {
            const { id_token } = req.body;

            if (!id_token) {
                throw new AppError("id_token requis", 400);
            }

            const result = await AuthService.loginWithGoogle(id_token);

            await recordSecurityEvent(req, {
                action: SECURITY_ACTIONS.CLIENT_LOGIN_SUCCESS, account_id: result.user.id, account_type: "client",
                details: { provider: "google" }
            })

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

            const { before, admin: result } = await AuthService.updateAdminStatus(account_id, status);
            await emailAdminStatusChanged(result, before, result.status);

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
    }

    async updateAvatarController(req: Request, res: Response) {
        try {
            if (!req.user || req.user.account_type !== "client") throw new AppError("Non authentifié", 401);
            const avatar = req.method === "DELETE" ? null : req.body?.avatar;
            const result = await AuthService.updateAvatar(req.user.account_id, avatar);
            res.status(200).json(createApiResponse(true, result, avatar === null ? "Photo supprimée" : "Photo mise à jour"));
        } catch (error: any) {
            handleApiResponseError(error, res);
        }
    }

    async requestPasswordChangeCodeController(req: Request, res: Response) {
        try {
            if (!req.user) throw new AppError("Non authentifié", 401);
            if (req.user.account_type !== "client") throw new AppError("Réservé aux comptes marchands", 403);
            const { oldPassword, newPassword } = req.body ?? {};
            const result = await AuthService.requestPasswordChangeCode(req.user.account_id, oldPassword, newPassword);
            res.status(200).json(createApiResponse(true, result, "Code de vérification envoyé par e-mail"));
        } catch (error: any) {
            handleApiResponseError(error, res);
        }
    }

    async changePasswordController(req: Request, res: Response) {
        try {
            const { oldPassword, newPassword, code } = req.body;

            if (!req.user) {
                throw new AppError("Non authentifié", 401);
            }

            const result = await AuthService.changePassword(
                req.user.account_id,
                oldPassword,
                newPassword,
                req.user.account_type,
                code
            );

            await recordSecurityEvent(req, { action: SECURITY_ACTIONS.PASSWORD_CHANGED })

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
                        error.errorCode
                    )
                );
            }

            return res.status(500).json(
                createApiResponse(false, null, "Internal server error")
            );
        }
    }

    /** Mot de passe oublié : la réponse ne dit jamais si l'adresse correspond à un compte. */
    async forgotPasswordController(req: Request, res: Response) {
        try {
            const email = typeof req.body?.email === "string" ? req.body.email.trim() : "";
            if (!/^\S+@\S+\.\S+$/.test(email)) throw new AppError("Adresse e-mail invalide", 400);
            const accountType = parseAccountType(req.body?.account_type);

            // traité après la réponse : sa durée ne doit pas trahir l'existence du compte
            void PasswordResetService.request(email, accountType)
                .then(async (accountId) => {
                    if (!accountId) return;
                    await recordSecurityEvent(req, {
                        action: SECURITY_ACTIONS.PASSWORD_RESET_REQUESTED,
                        account_id: accountId,
                        account_type: accountType,
                    });
                })
                .catch((error) => logger.error("Envoi du lien de réinitialisation impossible", error));

            return res.status(200).json(
                createApiResponse(true, null, "Si un compte correspond à cette adresse, un lien vient d'être envoyé.")
            );
        } catch (error: any) {
            return handleApiResponseError(error, res);
        }
    }

    async resetPasswordController(req: Request, res: Response) {
        try {
            const { account_id, token, newPassword } = req.body ?? {};
            const accountType = parseAccountType(req.body?.account_type);

            await PasswordResetService.reset(account_id, token, newPassword, accountType);
            await recordSecurityEvent(req, {
                action: SECURITY_ACTIONS.PASSWORD_RESET,
                account_id,
                account_type: accountType,
            });

            return res.status(200).json(createApiResponse(true, null, "Mot de passe réinitialisé avec succès"));
        } catch (error: any) {
            return handleApiResponseError(error, res);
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
                        error.errorCode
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

    async getProfileLock(req: Request, res: Response) {
        try {
            if (!req.user) throw new AppError("Non authentifié", 401);
            if (req.user.account_type !== "client") throw new AppError("Réservé aux comptes clients", 403);

            const result = await AuthService.getProfileLock(req.user.account_id)
            return res.status(200).json(createApiResponse(true, result, "statut de verrouillage du profil récupéré"))
        } catch (error: any) {
            handleApiResponseError(error, res)
        }
    }

    async updateClientProfile(req: Request, res: Response) {
        try {
            if (!req.user) throw new AppError("Non authentifié", 401);
            if (req.user.account_type !== "client") throw new AppError("Réservé aux comptes clients", 403);

            const { firstname, lastname, telephone } = req.body ?? {}
            const result = await AuthService.updateClientProfile(req.user.account_id, { firstname, lastname, telephone })

            if (result.blocked) {
                // tentative de modification d'identité alors que le KYC est en cours / validé
                await recordSecurityEvent(req, {
                    action: SECURITY_ACTIONS.CLIENT_PROFILE_UPDATE_BLOCKED,
                    details: { fields: Object.keys(result.changes), reason: "KYC_LOCKED" },
                })
                throw new AppError(result.reason!, 403)
            }

            if (Object.keys(result.changes).length) {
                await recordSecurityEvent(req, {
                    action: SECURITY_ACTIONS.CLIENT_PROFILE_UPDATED,
                    details: { email: result.profile.email, changes: result.changes },
                })
            }
            return res.status(200).json(createApiResponse(true, result.profile, "profil mis à jour avec succès"))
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
            // le propriétaire est super_admin du nouveau workspace : le jeton doit être réémis
            const session = await AuthService.issueClientSession(req.user.account_id)
            AuthControllers.setCookie(res, "ACCESS_TOKEN", session.access)
            res.status(201).json(createApiResponse(true, { ...result, session: { roles: session.roles, permissions: session.permissions, workspace: session.workspace } }, "workspace créé avec succès"))
        } catch (error: any) {
            handleApiResponseError(error, res)
        }
    }

    async listMyWorkspaces(req: Request, res: Response) {
        try {
            if (!req.user || req.user.account_type !== "client") throw new AppError("Non authentifié", 401);
            const workspaces = await AuthService.listWorkspaces(req.user.account_id);
            const current = await AuthService.resolveUserWorkspace(req.user.account_id);
            res.status(200).json(createApiResponse(true, { current_id: current?.id ?? null, workspaces }, "Workspaces récupérés avec succès"));
        } catch (error: any) {
            handleApiResponseError(error, res);
        }
    }

    async switchWorkspace(req: Request, res: Response) {
        try {
            if (!req.user || req.user.account_type !== "client") throw new AppError("Non authentifié", 401);
            const workspaceId = String(req.body?.workspace_id ?? "");
            if (!/^[0-9a-f-]{36}$/i.test(workspaceId)) throw new AppError("workspace_id invalide", 400);

            await AuthService.switchWorkspace(req.user.account_id, workspaceId);
            const session = await AuthService.issueClientSession(req.user.account_id);
            AuthControllers.setCookie(res, "ACCESS_TOKEN", session.access);

            await recordSecurityEvent(req, {
                action: SECURITY_ACTIONS.WORKSPACE_SWITCHED,
                details: { workspace_id: workspaceId },
            });

            res.status(200).json(createApiResponse(
                true,
                { roles: session.roles, permissions: session.permissions, workspace: session.workspace },
                "Workspace actif modifié",
            ));
        } catch (error: any) {
            handleApiResponseError(error, res);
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

            const session = await AuthService.issueClientSession(req.user.account_id);
            AuthControllers.setCookie(res, "ACCESS_TOKEN", session.access);

            return res.status(201).json(
                createApiResponse(
                    true,
                    { ...result, session: { roles: session.roles, permissions: session.permissions, workspace: session.workspace } },
                    "Workspace créé et invitations envoyées avec succès",
                ),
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

            await recordSecurityEvent(req, {
                action: SECURITY_ACTIONS.MEMBER_ADDED,
                details: { workspace_id, target_id: account_id }
            })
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

            if (req.user.account_type === "admin") assertPermission(req.user, "workspace:read");
            const result = await AuthService.getWorkspaceById(workspace_id as string);

            // un marchand ne consulte que les workspaces dont il fait partie
            const user = req.user as { account_id?: string; account_type?: string; workspace_id?: string | null };
            if (user.account_type === "client") {
                // les droits du jeton sont ceux du workspace actif uniquement
                if (user.workspace_id?.toLowerCase() !== String(workspace_id).toLowerCase()) {
                    throw new AppError("Cette ressource appartient à un autre de vos workspaces : sélectionnez-le d'abord", 403);
                }
                const workspace = result as any;
                const isMember = workspace?.owner?.id === user.account_id || workspace?.owner_id === user.account_id
                    || (workspace?.members ?? []).some((m: any) => (m.account?.id ?? m.account_id) === user.account_id);
                if (!isMember) throw new AppError("Vous n'êtes pas membre de ce workspace", 403);
            }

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

            assertPermission(req.user, "workspace:read");
            const result = await listWorkspaces(req.query as Record<string, unknown>);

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

            await recordSecurityEvent(req, {
                action: SECURITY_ACTIONS.MEMBER_REMOVED,
                details: { workspace_id, target_id: account_id }
            })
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

            assertSuperAdmin(req.user);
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
            if (req.user.workspace_id?.toLowerCase() !== String(workspace_id).toLowerCase()) {
                throw new AppError("Cette ressource appartient à un autre de vos workspaces : sélectionnez-le d'abord", 403);
            }
            const payload={email,workspace_id,role,inviter_id:req.user.account_id}
            const result=await WorkspaceInvitaion.createInvitation(payload)
            await recordSecurityEvent(req, {
                action: SECURITY_ACTIONS.INVITATION_SENT,
                details: { workspace_id, email: String(email).toLowerCase(), role, invitation_id: result.invitation.id }
            })

            return res.status(201).json(createApiResponse(
                true,
                result,
                result.resent ? "Invitation renvoyée" : "Invitation créée avec succès"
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
            await recordSecurityEvent(req, {
                action: SECURITY_ACTIONS.INVITATION_CANCELLED,
                details: { workspace_id, invitation_id }
            })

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
            await recordSecurityEvent(req, {
                action: SECURITY_ACTIONS.INVITATION_ACCEPTED, account_type: "client",
                details: { workspace_id: result.workspace.id, email: result.email, account_created: result.account_created }
            })
            return res.status(200).json(createApiResponse(true, result, "Invitation acceptée"));
        } catch (error) {
            handleApiResponseError(error, res);
        }
    }

    async declineInvitation(req: Request, res: Response) {
        try {
            const result = await WorkspaceInvitaion.declineInvitation(req.params.token as string);
            await recordSecurityEvent(req, {
                action: SECURITY_ACTIONS.INVITATION_DECLINED, account_type: "client",
                details: { workspace_id: result.workspace_id, email: result.email }
            })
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
                if (account?.account_type === "admin" || account?.account_type === "client") {
                    await recordSecurityEvent(req, { action: SECURITY_ACTIONS.LOGOUT, account_id: account.account_id, account_type: account.account_type });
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
