import { comparePasswords, generateTemporaryPassword, hashPassword, validateCreateUser } from "./lib/helper";
import { SecurityService, type SessionMeta } from "./security/security.service"
import { generateRefreshToken, generateToken, hashToken } from "./lib/jsonwebtoken";
import { prisma } from "./lib/prisma.client";
import { CreateUserDTO, CreateWorkspaceDTO } from "./types";
import { AppError, generateCode } from "@app/shared"
import { OAuth2Client } from "google-auth-library";
import axios from "axios";
import { config } from "./config/config";
import { account_status } from "./generated/prisma/enums";

const googleClient = new OAuth2Client(config.google_client_id);


/**
 * @author Isaac AKEBE
 * @version 0.0.0
 */


import { ActionOtpService } from "./security/action-otp";
import { currentWorkspaceOf, listUserWorkspaces, MAX_OWNED_WORKSPACES, type UserWorkspace } from "./workspace/current";

export class AuthService {

    static async getUserPermissions(
        account_id: string,
        account_type: "admin" | "client"
    ) {

        if (account_type === "admin") {

            const roles = await prisma.adminAccountRole.findMany({
                where: { admin_account_id: account_id },
                include: { admin_role: true }
            });

            const permissionsArrays = await Promise.all(
                roles.map(async (r) => {
                    const res = await prisma.adminRolePermission.findMany({
                        where: { admin_role_id: r.admin_role_id },
                        select: {
                            admin_permission: {
                                select: {
                                    code: true,
                                    description: true
                                }
                            }
                        }
                    });

                    return res.map(p => ({
                        code: p.admin_permission.code,
                        description: p.admin_permission.description
                    }));
                })
            );

            return {
                roles: roles.map(r => r.admin_role.name),
                permissions: permissionsArrays.flat(),
                workspace_id: null as string | null
            };
        }

        // =========================
        // CLIENT
        // =========================

        const workspace = await AuthService.resolveUserWorkspace(account_id);
        const roles = await AuthService.getWorkspaceRoles(account_id, workspace);

        const permissionsArrays = await Promise.all(
            roles.map(async (r) => {
                const res = await prisma.clientRolePermission.findMany({
                    where: { client_role_id: r.id },
                    select: {
                        client_permission: {
                            select: {
                                code: true,
                                description: true
                            }
                        }
                    }
                });

                return res.map(p => ({
                    code: p.client_permission.code,
                    description: p.client_permission.description
                }));
            })
        );

        return {
            roles: roles.map(r => r.name),
            permissions: permissionsArrays.flat(),
            workspace_id: workspace?.id ?? null
        };
    }

    /**
     * Rôle d'un client dans son workspace courant : propriétaire = super_admin, membre = rôle
     * de son adhésion (developer, le moins privilégié, s'il n'en a pas). Les rôles du compte
     * ne servent que tant qu'il n'a pas encore de workspace.
     */
    static async getWorkspaceRoles(
        account_id: string,
        workspace: { id: string; membership: "owner" | "member" } | null
    ): Promise<{ id: string; name: string }[]> {

        if (!workspace) {
            const accountRoles = await prisma.clientAccountRole.findMany({
                where: { client_account_id: account_id },
                include: { client_role: true }
            });
            return accountRoles.map(r => r.client_role);
        }

        if (workspace.membership === "member") {
            const member = await prisma.workspaceMember.findUnique({
                where: { workspace_id_account_id: { workspace_id: workspace.id, account_id } },
                include: { role: true }
            });
            if (member?.role) return [member.role];
        }

        const name = workspace.membership === "owner" ? "super_admin" : "developer";
        const role = await prisma.clientRole.findUnique({ where: { name } });
        return role ? [role] : [];
    }

    static async createAdmin(admin: CreateUserDTO) {

        const errors = validateCreateUser(admin)
        if (errors.length > 0) throw new AppError(errors.join(", "), 400)

        const existing = await prisma.adminAccount.findUnique({
            where: {
                email: admin.email
            }
        })

        if (existing) throw new AppError("Admin déjà existant", 409)

        let password_hash
        let temporaryPassword
        if (admin.password) {
            password_hash = await hashPassword(admin.password)
        } else {
            temporaryPassword = generateTemporaryPassword(10)
            password_hash = await hashPassword(temporaryPassword)
        }

        const new_admin = await prisma.adminAccount.create({
            data: {
                email: admin.email,
                firstname: admin.firstname,
                lastname: admin.lastname,
                telephone: admin.telephone,
                password_hash: password_hash,
                is_temporary_password: !admin.password,
                status: 'ACTIVE'
            }
        })

        if (temporaryPassword) {
            const random_str = generateTemporaryPassword(10)
            const reset_token = await hashPassword(random_str)
            await prisma.passwordResetToken.create({
                data: {
                    account_id: new_admin.id,
                    account_type: 'admin',
                    token_hash: reset_token,
                    expires_at: new Date(Date.now() + 48 * 60 * 60 * 1000) // expire après 48h
                }
            })
        }

        // configuration des rôles  
        const role = await prisma.adminRole.findUnique({
            where: {
                name: admin.role || 'admin'
            }
        })

        if (role) {
            await prisma.adminAccountRole.create({
                data: {
                    admin_account_id: new_admin.id,
                    admin_role_id: role.id
                }
            })
        }
        // ////////////////////////////////////////////////////

        const { password_hash: _, ...safeAdmin } = new_admin;

        return {
            ...safeAdmin,
            role,
            temporaryPassword: temporaryPassword
        }
    }

    static async loginAdmin(email: string, password: string, otp?: string, meta: SessionMeta = {}) {

        if (!email || !password)
            throw new AppError("identifiants de connexion requis", 400)

        const existing = await prisma.adminAccount.findUnique({
            where: {
                email
            }
        })

        if (!existing)
            throw new AppError("identifiants incorrects", 400)

        const same_pswd = await comparePasswords(
            existing.password_hash,
            password
        )

        if (!same_pswd)
            throw new AppError("identifiants incorrects", 400)

        // Vérifié après le mot de passe : on ne révèle pas l'état d'un compte à qui ne le possède pas.
        if (existing.status !== "ACTIVE") {
            throw new AppError("Compte administrateur suspendu ou désactivé.", 403)
        }

        // Double authentification : sans code, aucune session n'est ouverte.
        let secondFactor: "totp" | "recovery" | null = null
        if (existing.totp_enabled) {
            if (!otp) return { two_factor_required: true as const }
            secondFactor = (await SecurityService.verifySecondFactor(existing, otp, "admin")).method
        }

        // récupération des rôles
        const roles = await prisma.adminAccountRole.findMany({
            where: {
                admin_account_id: existing.id
            },
            include: {
                admin_role: true
            }
        })

        // récupération des permissions
        const permissionsArrays = await Promise.all(
            roles.map(async (r) => {

                const res = await prisma.adminRolePermission.findMany({
                    where: {
                        admin_role_id: r.admin_role_id
                    },
                    select: {
                        admin_permission: {
                            select: {
                                code: true,
                                description: true
                            }
                        }
                    }
                })

                return res.map(p => ({
                    code: p.admin_permission.code,
                    description: p.admin_permission.description
                }))
            })
        )

        // fusion des tableaux
        const permissions = permissionsArrays.flat()

        // génération du refresh token
        // const refresh_expire_date = new Date(Date.now() + 48 * 60 * 60 * 1000)
        const { token, tokenHash } = generateRefreshToken()
        await prisma.refreshToken.create({
            data: {
                account_id: existing.id,
                account_type: "admin",
                token: tokenHash,
                expires_at: new Date(Date.now() + 48 * 60 * 60 * 1000),
                user_agent: meta.user_agent?.slice(0, 300) ?? null,
                ip_address: meta.ip_address ?? null
            }
        })

        const access_token = await generateToken({
            account_id: existing.id,
            roles: roles.map(r => r.admin_role.name),
            permissions,
            account_type: "admin"
        })

        return {
            user: {
                id: existing.id,
                email: existing.email,
                firstname: existing.firstname,
                lastname: existing.lastname,
                is_temporary_password: existing.is_temporary_password,
                telephone: existing.telephone,
                account_type: "admin"
            },
            roles: roles.map(r => r.admin_role.name),
            permissions,
            second_factor: secondFactor,
            tokens: {
                access: access_token,
                refresh: token
            }
        }
    }

    static async rotateRefreshToken(account_id: string, oldToken: string) {

        if (!account_id) {
            throw new AppError("account_id requis", 400)
        }

        if (!oldToken) {
            throw new AppError("refresh token requis", 400)
        }

        // récupérer le token actuel
        const hash_old = hashToken(oldToken)
        // console.log("############## old token hashed #############", hash_old);

        const existingToken = await prisma.refreshToken.findUnique({
            where: {
                token: hash_old,
                AND: {
                    account_id: account_id
                }
            }
        })

        // console.log("refresh existingToken database",existingToken);

        if (!existingToken) {
            throw new AppError("refresh token invalide", 401)
        }

        if (existingToken.revoked_at || existingToken.expires_at < new Date()) {
            throw new AppError("refresh token expiré ou révoqué", 401)
        }

        // révoquer l'ancien
        await prisma.refreshToken.update({
            where: {
                token: hash_old
            },
            data: {
                revoked_at: new Date()
            }
        })

        const { token, tokenHash } = generateRefreshToken()

        const expires_at = new Date(Date.now() + 48 * 60 * 60 * 1000)

        // sauvegarder nouveau token
        await prisma.refreshToken.create({
            data: {
                account_id,
                account_type: existingToken.account_type,
                token: tokenHash,
                expires_at,
                // la session continue : on conserve l'appareil et l'adresse de la connexion d'origine
                user_agent: existingToken.user_agent,
                ip_address: existingToken.ip_address
            }
        })

        return {
            token,
            expires_at
        }
    }

    static async refreshAccessToken(account_id: string, oldToken: string, account_type: "admin" | "client" = "client") {
        if (!account_id) {
            throw new AppError("account_id requis", 400)
        }

        if (!oldToken) {
            throw new AppError("refresh token requis", 400)
        }

        // récupérer le token actuel
        const hash_old = hashToken(oldToken)
        const existingToken = await prisma.refreshToken.findUnique({
            where: {
                token: hash_old,
                AND: {
                    account_id: account_id
                }
            }
        })

        if (!existingToken) {
            throw new AppError("refresh token invalide", 401)
        }

        if (existingToken.revoked_at || existingToken.expires_at < new Date()) {
            throw new AppError("refresh token expiré ou révoqué", 401, "INVALID_REFRESH_TOKEN")
        }

        // un compte client suspendu ou désactivé ne peut plus prolonger sa session
        if (account_type === "client") {
            const account = await prisma.clientAccount.findUnique({ where: { id: account_id }, select: { status: true } })
            if (!account || account.status !== "ACTIVE") throw new AppError("Compte suspendu ou désactivé", 401, "ACCOUNT_DISABLED")
        }

        // récupération des permissions
        const user_permissions = await AuthService.getUserPermissions(account_id, account_type)
        // console.log("############# permissions #############",user_permissions);

        // générer un nouveau token d'accès

        const access_token = await generateToken({
            account_id,
            roles: user_permissions.roles,
            permissions: user_permissions.permissions,
            workspace_id: user_permissions.workspace_id,
            account_type: account_type
        })

        return {
            tokens: {
                access: access_token,
            }
        }
    }

    static async createClient(client: CreateUserDTO) {
        const errors = validateCreateUser(client)
        if (errors.length > 0) throw new AppError(errors.join(", "), 400)

        const existing = await prisma.clientAccount.findUnique({
            where: {
                email: client.email
            }
        })

        if (existing) throw new AppError("Utilisateur déjà existant", 409)

        let password_hash
        let temporaryPassword
        if (client.password) {
            password_hash = await hashPassword(client.password)
        } else {
            temporaryPassword = generateTemporaryPassword(10)
            password_hash = await hashPassword(temporaryPassword)
        }

        const new_client = await prisma.clientAccount.create({
            data: {
                email: client.email,
                firstname: client.firstname,
                lastname: client.lastname,
                telephone: client.telephone,
                password_hash: password_hash,
                is_temporary_password: !client.password,
                status: 'ACTIVE'
            }
        })

        if (temporaryPassword) {
            const random_str = generateTemporaryPassword(10)
            const reset_token = await hashPassword(random_str)
            await prisma.passwordResetToken.create({
                data: {
                    account_id: new_client.id,
                    account_type: 'client',
                    token_hash: reset_token,
                    expires_at: new Date(Date.now() + 48 * 60 * 60 * 1000) // expire après 48h
                }
            })
        }

        // configuration des rôles  
        const role = await prisma.clientRole.findUnique({
            where: {
                name: client.role || 'admin'
            }
        })

        if (role) {
            await prisma.clientAccountRole.create({
                data: {
                    client_account_id: new_client.id,
                    client_role_id: role.id
                }
            })
        }
        // ////////////////////////////////////////////////////

        const { password_hash: _, ...safeClient } = new_client;

        return {
            ...safeClient,
            role,
            temporaryPassword: temporaryPassword
        }
    }

    static async loginClient(email: string, password: string, otp?: string, meta: SessionMeta = {}) {

        if (!email || !password)
            throw new AppError("identifiants de connexion requis", 400)

        const existing = await prisma.clientAccount.findUnique({
            where: { email }
        })

        if (!existing)
            throw new AppError("identifiants incorrects", 400)

        if (existing.status !== "ACTIVE") {
            throw new AppError(
                existing.status === "SUSPENDED"
                    ? "Compte suspendu. Contactez le support LupétoPay."
                    : "Compte bloqué. Vous n'êtes pas autorisé à accéder à ce compte.",
                403
            );
        }

        if (!existing.password_hash) {
            throw new AppError("Ce compte utilise uniquement une connexion externe (Google)", 400)
        }

        const same_pswd = await comparePasswords(
            existing.password_hash,
            password
        )

        if (!same_pswd)
            throw new AppError("identifiants incorrects", 400)

        // Double authentification : sans code, aucune session n'est ouverte et le client
        // est invité à renvoyer ses identifiants avec le code.
        let secondFactor: "totp" | "recovery" | null = null
        if (existing.totp_enabled) {
            if (!otp) return { two_factor_required: true as const }
            secondFactor = (await SecurityService.verifySecondFactor(existing, otp)).method
        }

        const { roles: roleNames, permissions } = await AuthService.getUserPermissions(existing.id, "client")

        const workspace = await AuthService.resolveUserWorkspace(existing.id)

        const { token, tokenHash } = generateRefreshToken()

        await prisma.refreshToken.create({
            data: {
                account_id: existing.id,
                account_type: "client",
                token: tokenHash,
                expires_at: new Date(Date.now() + 48 * 60 * 60 * 1000),
                user_agent: meta.user_agent?.slice(0, 300) ?? null,
                ip_address: meta.ip_address ?? null
            }
        })

        const access_token = await generateToken({
            account_id: existing.id,
            roles: roleNames,
            permissions,
            workspace_id: workspace?.id ?? null,
            account_type: "client"
        })

        return {
            user: {
                id: existing.id,
                email: existing.email,
                firstname: existing.firstname,
                lastname: existing.lastname,
                avatar: existing.avatar,
                is_temporary_password: existing.is_temporary_password,
                account_type: "client"
            },
            roles: roleNames,
            permissions,
            workspace,
            second_factor: secondFactor,
            tokens: {
                access: access_token,
                refresh: token
            }
        }
    }

    // Connexion / inscription client via Google (id_token vérifié côté backend)
    static async loginWithGoogle(idToken: string) {
        if (!idToken) throw new AppError("id_token requis", 400);
        if (!config.google_client_id) throw new AppError("Google OAuth non configuré", 500);

        let payload;
        try {
            const ticket = await googleClient.verifyIdToken({
                idToken,
                audience: config.google_client_id
            });
            payload = ticket.getPayload();
        } catch {
            throw new AppError("Token Google invalide", 401);
        }

        if (!payload || !payload.email) {
            throw new AppError("Token Google invalide", 401);
        }

        if (!payload.email_verified) {
            throw new AppError("Email Google non vérifié", 401);
        }

        console.log("payload", payload);

        const providerId = payload.sub;
        const email = payload.email;

        const identity = await prisma.externalIdentity.findUnique({
            where: {
                provider_provider_id: {
                    provider: "GOOGLE",
                    provider_id: providerId
                }
            }
        });

        let clientAccount;

        if (identity) {
            if (!identity.client_account_id) {
                throw new AppError("Identité externe invalide", 500);
            }

            clientAccount = await prisma.clientAccount.findUnique({
                where: { id: identity.client_account_id }
            });

            if (!clientAccount) throw new AppError("Compte introuvable", 404);
        } else {
            clientAccount = await prisma.clientAccount.findUnique({ where: { email } });

            if (clientAccount) {
                await prisma.externalIdentity.create({
                    data: {
                        provider: "GOOGLE",
                        provider_id: providerId,
                        account_type: "CLIENT",
                        account_id: clientAccount.id,
                        email,
                        client_account_id: clientAccount.id
                    }
                });
            } else {
                clientAccount = await prisma.clientAccount.create({
                    data: {
                        email,
                        firstname: payload.given_name || "Google",
                        lastname: payload.family_name || "User",
                        telephone: "",
                        password_hash: null,
                        status: "ACTIVE"
                    }
                });

                await prisma.externalIdentity.create({
                    data: {
                        provider: "GOOGLE",
                        provider_id: providerId,
                        account_type: "CLIENT",
                        account_id: clientAccount.id,
                        email,
                        client_account_id: clientAccount.id
                    }
                });

                const role = await prisma.clientRole.findUnique({ where: { name: "super_admin" } });
                if (role) {
                    await prisma.clientAccountRole.create({
                        data: {
                            client_account_id: clientAccount.id,
                            client_role_id: role.id
                        }
                    });
                }
            }
        }

        if (clientAccount.status !== "ACTIVE") {
            throw new AppError(
                clientAccount.status === "SUSPENDED"
                    ? "Compte suspendu. Contactez le support LupétoPay."
                    : "Compte bloqué. Vous n'êtes pas autorisé à accéder à ce compte.",
                403
            );
        }

        const { roles: roleNames, permissions } = await AuthService.getUserPermissions(clientAccount.id, "client");

        const workspace = await AuthService.resolveUserWorkspace(clientAccount.id)

        const { token, tokenHash } = generateRefreshToken();

        await prisma.refreshToken.create({
            data: {
                account_id: clientAccount.id,
                account_type: "client",
                token: tokenHash,
                expires_at: new Date(Date.now() + 48 * 60 * 60 * 1000)
            }
        });

        const access_token = await generateToken({
            account_id: clientAccount.id,
            roles: roleNames,
            permissions,
            workspace_id: workspace?.id ?? null,
            account_type: "client"
        });

        return {
            user: {
                id: clientAccount.id,
                email: clientAccount.email,
                firstname: clientAccount.firstname,
                lastname: clientAccount.lastname,
                avatar: clientAccount.avatar,
                account_type: "client"
            },
            roles: roleNames,
            permissions,
            workspace,
            tokens: {
                access: access_token,
                refresh: token
            }
        }
    }

    /**
     * Workspace actif d'un compte : le dernier utilisé, sinon le premier accessible. Les droits,
     * le jeton et le journal d'activité s'y rapportent. Cf. workspace/current.ts.
     */
    static async resolveUserWorkspace(accountId: string) {
        const current = await currentWorkspaceOf(accountId);
        return current && { id: current.id, name: current.name, code: current.code, membership: current.membership };
    }

    /** Jeton d'accès et droits du compte dans son workspace actif (après connexion, création ou changement). */
    static async issueClientSession(accountId: string) {
        const { roles, permissions, workspace_id } = await AuthService.getUserPermissions(accountId, "client")
        const workspace = await AuthService.resolveUserWorkspace(accountId)
        const access = await generateToken({ account_id: accountId, roles, permissions, workspace_id, account_type: "client" })
        return { access, roles, permissions, workspace }
    }

    static listWorkspaces(accountId: string): Promise<UserWorkspace[]> {
        return listUserWorkspaces(accountId);
    }

    /** Change de workspace actif ; l'appelant doit ensuite réémettre le jeton d'accès. */
    static async switchWorkspace(accountId: string, workspaceId: string) {
        const workspaces = await listUserWorkspaces(accountId);
        const target = workspaces.find((w) => w.id === workspaceId);
        if (!target) throw new AppError("Vous n'êtes pas membre de ce workspace", 403);
        if (target.status !== "ACTIVE") throw new AppError("Ce workspace est suspendu ou désactivé", 403);

        await prisma.clientAccount.update({ where: { id: accountId }, data: { last_workspace_id: workspaceId } });
        return target;
    }

    static async updateAdminStatus(account_id: string, status: string) {

        if (!account_id) {
            throw new AppError("account_id requis", 400);
        }

        if (!status) {
            throw new AppError("status requis", 400);
        }

        const admin = await prisma.adminAccount.findUnique({
            where: { id: account_id }
        });

        if (!admin) {
            throw new AppError("Compte admin introuvable", 404);
        }

        const updated = await prisma.adminAccount.update({
            where: { id: account_id },
            data: {
                status
            }
        });

        const { password_hash, ...safeAdmin } = updated;

        return safeAdmin;
    }

    static async updateClientStatus(account_id: string, status: account_status) {

        if (!account_id) {
            throw new AppError("account_id requis", 400);
        }

        if (!status) {
            throw new AppError("status requis", 400);
        }

        const client = await prisma.clientAccount.findUnique({
            where: { id: account_id }
        });

        if (!client) {
            throw new AppError("Compte client introuvable", 404);
        }

        const updated = await prisma.clientAccount.update({
            where: { id: account_id },
            data: {
                status
            }
        });

        const { password_hash, ...safeClient } = updated;

        return safeClient;
    }

    // Changer Mot de passe, utilisateur connecté
    /**
     * Première étape du changement de mot de passe d'un compte marchand : vérifie l'ancien mot
     * de passe puis envoie un code par e-mail, à saisir avec la confirmation.
     */
    static async requestPasswordChangeCode(account_id: string, oldPassword: string, newPassword: string) {
        if (!oldPassword || !newPassword) throw new AppError("ancien et nouveau mot de passe requis", 400);
        if (newPassword.length < 8) throw new AppError("Le nouveau mot de passe doit contenir au moins 8 caractères", 400);
        if (oldPassword === newPassword) throw new AppError("Le nouveau mot de passe doit être différent de l'actuel", 400);

        const user = await prisma.clientAccount.findUnique({ where: { id: account_id } });
        if (!user) throw new AppError("Compte introuvable", 404);
        if (!user.password_hash) throw new AppError("Ce compte utilise uniquement une connexion externe (Google)", 400);
        if (!(await comparePasswords(user.password_hash, oldPassword))) throw new AppError("Ancien mot de passe incorrect", 400);

        return ActionOtpService.send(account_id, "password-change", "modifier votre mot de passe LupétoPay");
    }

    static async changePassword(
        account_id: string,
        oldPassword: string,
        newPassword: string,
        account_type: "admin" | "client",
        code?: string
    ) {
        if (!account_id) throw new AppError("account_id requis", 400);
        if (!oldPassword || !newPassword) {
            throw new AppError("ancien et nouveau mot de passe requis", 400);
        }

        switch (account_type) {
            case "admin": {
                const user = await prisma.adminAccount.findUnique({
                    where: { id: account_id }
                });

                if (!user) throw new AppError("Compte introuvable", 404);

                const isValid = await comparePasswords(user.password_hash, oldPassword);
                if (!isValid) throw new AppError("Ancien mot de passe incorrect", 400);

                const updated = await prisma.adminAccount.update({
                    where: { id: account_id },
                    data: {
                        password_hash: await hashPassword(newPassword),
                        is_temporary_password: false
                    }
                });

                const { password_hash, ...safe } = updated;
                return safe;
            }

            case "client": {
                const user = await prisma.clientAccount.findUnique({
                    where: { id: account_id }
                });

                if (!user) throw new AppError("Compte introuvable", 404);

                if (!user.password_hash) {
                    throw new AppError("Ce compte utilise uniquement une connexion externe (Google)", 400)
                }

                const isValid = await comparePasswords(user.password_hash, oldPassword);
                if (!isValid) throw new AppError("Ancien mot de passe incorrect", 400);

                // le code reçu par e-mail confirme que le titulaire du compte est bien à l'origine du changement
                ActionOtpService.verify(account_id, "password-change", String(code ?? "").trim());

                const updated = await prisma.clientAccount.update({
                    where: { id: account_id },
                    data: {
                        password_hash: await hashPassword(newPassword),
                        is_temporary_password: false
                    }
                });

                const { password_hash, ...safe } = updated;
                return safe;
            }

            default:
                throw new AppError("Type de compte invalide", 400);
        }
    }

    // Mot de passe oublié, mot de passe temporaire
    static async resetPasswordWithToken(
        account_id: string,
        token: string,
        newPassword: string,
        account_type: "admin" | "client"
    ) {
        if (!account_id || !token || !newPassword) {
            throw new AppError("données manquantes", 400);
        }

        const hashedToken = hashToken(token);

        const resetToken = await prisma.passwordResetToken.findFirst({
            where: {
                account_id,
                token_hash: hashedToken,
                account_type
            }
        });

        if (!resetToken) throw new AppError("Token invalide", 401);
        if (resetToken.expires_at < new Date()) {
            throw new AppError("Token expiré", 401);
        }

        switch (account_type) {
            case "admin": {
                const updated = await prisma.adminAccount.update({
                    where: { id: account_id },
                    data: {
                        password_hash: await hashPassword(newPassword),
                        is_temporary_password: false
                    }
                });

                await prisma.passwordResetToken.deleteMany({
                    where: { account_id, account_type }
                });

                const { password_hash, ...safe } = updated;
                return safe;
            }

            case "client": {
                const updated = await prisma.clientAccount.update({
                    where: { id: account_id },
                    data: {
                        password_hash: await hashPassword(newPassword),
                        is_temporary_password: false
                    }
                });

                await prisma.passwordResetToken.deleteMany({
                    where: { account_id, account_type }
                });

                const { password_hash, ...safe } = updated;
                return safe;
            }

            default:
                throw new AppError("Type de compte invalide", 400);
        }
    }

    static async forceChangeTemporaryPassword(
        account_id: string,
        newPassword: string,
        account_type: "admin" | "client"
    ) {
        if (!account_id || !newPassword) {
            throw new AppError("données manquantes", 400);
        }

        switch (account_type) {
            case "admin": {
                const user = await prisma.adminAccount.findUnique({
                    where: { id: account_id }
                });

                if (!user) throw new AppError("Compte introuvable", 404);

                if (!user.is_temporary_password) {
                    throw new AppError("Pas un mot de passe temporaire", 400);
                }

                const updated = await prisma.adminAccount.update({
                    where: { id: account_id },
                    data: {
                        password_hash: await hashPassword(newPassword),
                        is_temporary_password: false
                    }
                });

                const { password_hash, ...safe } = updated;
                return safe;
            }

            case "client": {
                const user = await prisma.clientAccount.findUnique({
                    where: { id: account_id }
                });

                if (!user) throw new AppError("Compte introuvable", 404);

                if (!user.is_temporary_password) {
                    throw new AppError("Pas un mot de passe temporaire", 400);
                }

                const updated = await prisma.clientAccount.update({
                    where: { id: account_id },
                    data: {
                        password_hash: await hashPassword(newPassword),
                        is_temporary_password: false
                    }
                });

                const { password_hash, ...safe } = updated;
                return safe;
            }

            default:
                throw new AppError("Type de compte invalide", 400);
        }
    }

    /**
     * Les informations d'identité (nom, prénom, téléphone) du propriétaire du workspace
     * sont rattachées à son dossier KYC : elles sont verrouillées dès que le dossier est
     * en cours d'examen ou validé. Les autres membres ne sont pas concernés par le KYC.
     * Échec fermé : si le partner-service est injoignable, on refuse la modification.
     */
    static async getProfileLock(account_id: string): Promise<{ locked: boolean; reason?: string }> {
        const owned = await prisma.workspace.findMany({ where: { owner_id: account_id }, select: { id: true } })

        for (const workspace of owned) {
            let kycStatus: string | undefined
            try {
                const response = await axios.get(
                    `${config.partner_service_url}/workspace/${workspace.id}/verify/status`
                )
                kycStatus = response.data?.data?.kyc_status
            } catch (error: any) {
                if (error.response?.status === 404) continue
                throw new AppError("Impossible de vérifier le statut KYC. Réessayez plus tard.", 503)
            }

            if (kycStatus === "IN_REVIEW" || kycStatus === "VALIDATED") {
                return {
                    locked: true,
                    reason: "Votre dossier KYC est en cours d'examen ou validé : ces informations ne sont plus modifiables. Contactez le support LupétoPay."
                }
            }
        }
        return { locked: false }
    }

    /** Photo de profil : data URL image/jpeg|png|webp réduite par l'interface ; null pour la retirer. */
    static async updateAvatar(account_id: string, avatar: unknown) {
        if (avatar !== null) {
            if (typeof avatar !== "string" || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(avatar)) {
                throw new AppError("Image invalide : formats acceptés JPEG, PNG ou WebP", 400)
            }
            if (avatar.length > 90_000) throw new AppError("Image trop volumineuse", 413)
        }
        await prisma.clientAccount.update({ where: { id: account_id }, data: { avatar } })
        return { avatar }
    }

    static async updateClientProfile(
        account_id: string,
        dto: { firstname?: string; lastname?: string; telephone?: string }
    ) {
        const user = await prisma.clientAccount.findUnique({ where: { id: account_id } })
        if (!user) throw new AppError("Compte introuvable", 404)

        const data: { firstname?: string; lastname?: string; telephone?: string } = {}
        const changes: Record<string, { before: string; after: string }> = {}

        const track = (field: "firstname" | "lastname" | "telephone", value: string) => {
            if (value === user[field]) return
            data[field] = value
            changes[field] = { before: user[field], after: value }
        }

        if (dto.firstname !== undefined) {
            const value = String(dto.firstname).trim()
            if (value.length < 2 || value.length > 50) throw new AppError("Le prénom doit contenir entre 2 et 50 caractères", 400)
            track("firstname", value)
        }
        if (dto.lastname !== undefined) {
            const value = String(dto.lastname).trim()
            if (value.length < 2 || value.length > 50) throw new AppError("Le nom doit contenir entre 2 et 50 caractères", 400)
            track("lastname", value)
        }
        if (dto.telephone !== undefined) {
            const value = String(dto.telephone).trim()
            if (!/^[0-9+\-\s()]{8,20}$/.test(value)) {
                throw new AppError("Format de téléphone invalide (8-20 caractères, chiffres, +, -, espaces, parenthèses)", 400)
            }
            track("telephone", value)
        }

        const { password_hash: _hash, ...unchanged } = user
        if (!Object.keys(data).length) return { profile: unchanged, changes, blocked: false }

        const lock = await AuthService.getProfileLock(account_id)
        if (lock.locked) return { profile: unchanged, changes, blocked: true, reason: lock.reason! }

        const updated = await prisma.clientAccount.update({ where: { id: account_id }, data })
        const { password_hash, ...safe } = updated
        return { profile: safe, changes, blocked: false }
    }

    // récupérer les données de session de l'utilisateur courant
    static async getCurrentUser(account_id: string, account_type: 'admin' | 'client') {
        if (!account_id) throw new AppError("account_id manquant", 400)
        switch (account_type) {

            case "admin": {
                const user = await prisma.adminAccount.findUnique({
                    where: { id: account_id },
                })
                if (!user) throw new AppError("Compte introuvable", 404)

                const { password_hash, is_temporary_password, created_at, updated_at, status, ...safe } = user
                return safe
            }
            case "client": {
                const user = await prisma.clientAccount.findUnique({
                    where: { id: account_id }
                })

                if (!user) throw new AppError("Compte introuvable", 404)
                // secrets du compte : jamais renvoyés à l'interface
                const { password_hash, totp_secret, totp_last_step, ...safe } = user

                const { roles: roleNames, permissions } = await AuthService.getUserPermissions(safe.id, "client")
                const workspace = await AuthService.resolveUserWorkspace(safe.id)

                return {
                    // has_password : faux pour un compte créé uniquement via Google,
                    // qui ne peut donc pas changer de mot de passe.
                    user: { ...safe, account_type: "client", has_password: Boolean(password_hash) },
                    roles: roleNames,
                    permissions,
                    workspace
                }
            }
        }
    }

    // Révoque un refresh token (déconnexion). Silencieux si le token est inconnu ;
    // retourne le compte concerné pour la journalisation.
    static async revokeRefreshToken(token: string) {
        if (!token) return null;

        const hashed = hashToken(token);
        const existing = await prisma.refreshToken.findUnique({
            where: { token: hashed },
            select: { account_id: true, account_type: true }
        });

        await prisma.refreshToken.updateMany({
            where: { token: hashed, revoked_at: null },
            data: { revoked_at: new Date() }
        });

        return existing;
    }

    static async createWorkspace(workspace: CreateWorkspaceDTO) {
        if (!workspace.name) throw new AppError("nom du workspace requis", 400)
        if (!workspace.onwer_id) throw new AppError("id du propriétaire requis", 400)

        const existing_client = await prisma.clientAccount.findUnique({
            where: { id: workspace.onwer_id }
        })

        if (!existing_client) throw new AppError("Compte client introuvable", 404)

        const owned = await prisma.workspace.count({ where: { owner_id: workspace.onwer_id } })
        if (owned >= MAX_OWNED_WORKSPACES) {
            throw new AppError(`Vous ne pouvez pas posséder plus de ${MAX_OWNED_WORKSPACES} workspaces`, 409)
        }

        const code = generateCode("WORK-", 8)

        const new_workspace = await prisma.workspace.create({
            data: {
                owner_id: workspace.onwer_id,
                name: workspace.name,
                code
            }
        })

        await prisma.clientAccount.update({ where: { id: workspace.onwer_id }, data: { last_workspace_id: new_workspace.id } })

        return new_workspace
    }

    static async addUserToWorkspace(workspaceId: string, accountId: string) {
        if (!workspaceId) throw new AppError("workspaceId requis", 400);
        if (!accountId) throw new AppError("accountId requis", 400);

        // vérifier workspace
        const workspace = await prisma.workspace.findUnique({
            where: { id: workspaceId }
        });

        if (!workspace) throw new AppError("Workspace introuvable", 404);

        if (workspace.owner_id === accountId) {
            throw new AppError("Action invalide : le propriétaire appartient automatiquement au workspace", 400);
        }

        // vérifier user
        const user = await prisma.clientAccount.findUnique({
            where: { id: accountId }
        });

        if (!user) throw new AppError("Utilisateur introuvable", 404);

        // vérifier si déjà membre
        const existingMember = await prisma.workspaceMember.findUnique({
            where: {
                workspace_id_account_id: {
                    workspace_id: workspaceId,
                    account_id: accountId
                }
            }
        });

        if (existingMember) {
            throw new AppError("Utilisateur déjà membre du workspace", 400);
        }

        return await prisma.workspaceMember.create({
            data: {
                workspace_id: workspaceId,
                account_id: accountId
            }
        });
    }

    static async getWorkspaceById(workspaceId: string) {
        if (!workspaceId) throw new AppError("workspaceId requis", 400);

        const workspace = await prisma.workspace.findUnique({
            where: { id: workspaceId },
            select: {
                id: true,
                name: true,
                code: true,

                owner: {
                    select: {
                        id: true,
                        email: true,
                        firstname: true,
                        lastname: true,
                        roles: {
                            select: {
                                client_role: {
                                    select: {
                                        name: true
                                    }
                                }
                            }
                        }
                    }
                },

                members: {
                    select: {
                        // rôle d'adhésion à CE workspace : c'est lui que modifie le propriétaire
                        role: { select: { name: true } },
                        account: {
                            select: {
                                id: true,
                                email: true,
                                firstname: true,
                                lastname: true,

                                roles: {
                                    select: {
                                        client_role: {
                                            select: {
                                                name: true
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        });

        if (!workspace) throw new AppError("Workspace introuvable", 404);

        // normalisation des rôles
        return {
            ...workspace,
            owner: {
                ...workspace.owner,
                role: workspace.owner.roles.map(r => r.client_role.name)[0],
                roles: undefined
            },
            members: workspace.members.map(m => ({
                account: {
                    id: m.account.id,
                    email: m.account.email,
                    firstname: m.account.firstname,
                    lastname: m.account.lastname,
                    // le rôle d'adhésion prime ; à défaut, rôle du compte (anciennes adhésions sans rôle)
                    role: m.role?.name ?? m.account.roles.map(r => r.client_role.name)[0],
                    roles: undefined
                }
            }))
        };
    }

    // Résout le workspace possédé par un compte client. Utilisé par les autres
    // services (ex: partner-service) pour rattacher une ressource au workspace
    // du compte appelant plutôt qu'au compte lui-même.
    static async getWorkspaceByOwnerId(accountId: string) {
        if (!accountId) throw new AppError("accountId requis", 400);

        const owned = (await listUserWorkspaces(accountId)).filter((w) => w.membership === "owner");
        const current = await currentWorkspaceOf(accountId);
        const workspace = owned.find((w) => w.id === current?.id) ?? owned[0];

        if (!workspace) throw new AppError("Aucun workspace trouvé pour ce compte", 404);

        return { id: workspace.id, name: workspace.name, code: workspace.code, owner_id: accountId };
    }

    /** Ids des workspaces dont la mise en production est validée (partner-service) ; vide si indisponible. */
    static async verifiedWorkspaceIds(): Promise<Set<string>> {
        try {
            const response = await axios.get(`${config.partner_service_url}/internal/verified-workspaces`, {
                timeout: 8000,
                headers: { "x-service-secret": config.internal_service_secret }
            })
            return new Set<string>(response.data?.data ?? [])
        } catch {
            return new Set()
        }
    }

    static async getAllWorkspaces() {
        const [workspaces, verified] = await Promise.all([this.queryAllWorkspaces(), this.verifiedWorkspaceIds()])
        return workspaces.map((workspace) => ({ ...workspace, verified: verified.has(workspace.id) }))
    }

    private static async queryAllWorkspaces() {
        return await prisma.workspace.findMany({
            include: {
                owner: {
                    select: {
                        id: true,
                        firstname: true,
                        lastname: true,
                        telephone: true,
                        email: true,
                        status: true,
                        roles: true
                    }
                },
                members: {
                    select: {
                        account: {
                            select: {
                                id: true,
                                firstname: true,
                                lastname: true,
                                telephone: true,
                                email: true,
                                status: true,
                                roles: true
                            }
                        }
                    }
                }
            }
        });
    }

    static async removeUserFromWorkspace(workspaceId: string, accountId: string, currentUserId?: string) {
        if (!workspaceId) throw new AppError("workspaceId requis", 400);
        if (!accountId) throw new AppError("accountId requis", 400);

        // 1. Vérifier workspace
        const workspace = await prisma.workspace.findUnique({
            where: { id: workspaceId }
        });

        if (!workspace) {
            throw new AppError("Workspace introuvable", 404);
        }

        // Empêcher de retirer le owner
        if (workspace.owner_id === accountId) {
            throw new AppError("Impossible de retirer le propriétaire du workspace", 400);
        }

        // Vérifier si membre existe
        const member = await prisma.workspaceMember.findUnique({
            where: {
                workspace_id_account_id: {
                    workspace_id: workspaceId,
                    account_id: accountId
                }
            }
        });

        if (!member) {
            throw new AppError("Membre introuvable dans ce workspace", 404);
        }

        // Seul le propriétaire retire un membre ; un membre peut se retirer lui-même.
        if (currentUserId && workspace.owner_id !== currentUserId && currentUserId !== accountId) {
            throw new AppError("Seul le propriétaire peut retirer un membre", 403);
        }

        // Suppression
        return await prisma.workspaceMember.delete({
            where: {
                workspace_id_account_id: {
                    workspace_id: workspaceId,
                    account_id: accountId
                }
            }
        });
    }

    static async deleteWorkspace(workspaceId: string) {
        if (!workspaceId) throw new AppError("workspaceId requis", 400);

        const workspace = await prisma.workspace.findUnique({
            where: { id: workspaceId }
        });

        if (!workspace) {
            throw new AppError("Workspace introuvable", 404);
        }

        return await prisma.workspace.delete({
            where: { id: workspaceId }
        });
    }

    static async clientExists(accountId: string): Promise<boolean> {
        if (!accountId) {
            throw new AppError("accountId requis", 400);
        }

        const client = await prisma.clientAccount.findUnique({
            where: { id: accountId },
            select: { id: true }
        });

        return client !== null;
    }

    static async adminExists(accountId: string): Promise<boolean> {
        if (!accountId) throw new AppError("accountId requis", 400);

        const admin = await prisma.adminAccount.findUnique({
            where: { id: accountId },
            select: { id: true }
        })

        return admin !== null
    }

}