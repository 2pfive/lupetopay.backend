import { AcceptInvitationDTO, CreateUserDTO, CreateWorkspaceWithMembersDTO, WorkspaceInvitationDTO } from "../types";
import { prisma } from "../lib/prisma.client";
import crypto from "crypto"
import { EventFactory, ROUTING_KEYS, SERVICES } from "@lupetopay/event-bus";
import { config, eventBus } from "../config/config";
import { hashPassword, logger, validateCreateUser } from "../lib/helper";
import { AppError } from "@app/shared";
import { MAX_OWNED_WORKSPACES } from "./current";
import { generateCode } from "@app/shared";

export class WorkspaceInvitaion {

    static async getWorkspaceInvitations(workspaceId: string, requesterId: string) {
        if (!workspaceId) throw new AppError("workspaceId requis", 400);
        if (!requesterId) throw new AppError("Identifiant utilisateur requis", 401);

        const workspace = await prisma.workspace.findUnique({
            where: { id: workspaceId },
            select: {
                id: true,
                name: true,
                code: true,
                owner_id: true,
                members: {
                    where: { account_id: requesterId },
                    select: { account_id: true },
                },
            },
        });

        if (!workspace) throw new AppError("Workspace introuvable", 404);

        const isOwner = workspace.owner_id === requesterId;
        const isMember = workspace.members.length > 0;

        if (!isOwner && !isMember) {
            throw new AppError("Vous n'êtes pas membre de ce workspace", 403);
        }

        const invitations = await prisma.workspaceInvitation.findMany({
            where: { workspace_id: workspaceId },
            orderBy: { created_at: "desc" },
            select: {
                id: true,
                email: true,
                status: true,
                expires_at: true,
                accepted_at: true,
                declined_at: true,
                cancelled_at: true,
                created_at: true,
                updated_at: true,
                role: {
                    select: {
                        id: true,
                        name: true,
                    },
                },
                inviter: {
                    select: {
                        firstname: true,
                        lastname: true,
                    },
                },
            },
        });

        return {
            workspace: {
                id: workspace.id,
                name: workspace.name,
                code: workspace.code,
                owner_id: workspace.owner_id,
            },
            invitations: invitations.map((invitation) => ({
                id: invitation.id,
                email: invitation.email,
                status: invitation.status,
                expires_at: invitation.expires_at,
                accepted_at: invitation.accepted_at,
                declined_at: invitation.declined_at,
                cancelled_at: invitation.cancelled_at,
                created_at: invitation.created_at,
                updated_at: invitation.updated_at,
                role: invitation.role,
                inviter: invitation.inviter,
            })),
        };
    }

    static async createWorkspaceWithMembers(data: CreateWorkspaceWithMembersDTO) {
        if (!data.name?.trim()) throw new AppError("nom du workspace requis", 400);
        if (!data.owner_id) throw new AppError("id du propriétaire requis", 400);
        if (data.members !== undefined && !Array.isArray(data.members)) {
            throw new AppError("members doit être une liste", 400);
        }

        const members = (data.members ?? []).map((member) => ({
            email: member.email?.toLowerCase().trim(),
            role: member.role?.trim(),
        }));
        const emails = members.map((member) => member.email);
        const uniqueEmails = [...new Set(emails)];

        if (members.some((member) => !member.email || !/^\S+@\S+\.\S+$/.test(member.email))) {
            throw new AppError("La liste contient une adresse email invalide", 400);
        }

        if (members.some((member) => !member.role)) {
            throw new AppError("Chaque membre doit avoir un rôle", 400);
        }

        if (uniqueEmails.length !== emails.length) {
            throw new AppError("La liste contient des adresses email en double", 400);
        }

        const result = await prisma.$transaction(async (tx) => {
            const owner = await tx.clientAccount.findUnique({
                where: { id: data.owner_id },
            });

            if (!owner) throw new AppError("Compte client introuvable", 404);

            if ((await tx.workspace.count({ where: { owner_id: data.owner_id } })) >= MAX_OWNED_WORKSPACES) {
                throw new AppError(`Vous ne pouvez pas posséder plus de ${MAX_OWNED_WORKSPACES} workspaces`, 409);
            }

            if (uniqueEmails.includes(owner.email.toLowerCase().trim())) {
                throw new AppError("Le propriétaire ne peut pas être invité dans son propre workspace", 400);
            }

            const workspace = await tx.workspace.create({
                data: {
                    owner_id: data.owner_id,
                    name: data.name.trim(),
                    code: generateCode("WORK-", 8),
                },
            });

            const invitations = [];

            for (const member of members) {
                const role = await tx.clientRole.findUnique({
                    where: { name: member.role },
                });

                if (!role) {
                    throw new AppError(`Rôle introuvable : ${member.role}`, 404);
                }

                const account = await tx.clientAccount.findUnique({
                    where: { email: member.email },
                });

                const token = crypto.randomBytes(32).toString("hex");
                const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
                const expiresAt = new Date();
                expiresAt.setDate(expiresAt.getDate() + 7);

                const invitation = await tx.workspaceInvitation.create({
                    data: {
                        workspace_id: workspace.id,
                        inviter_id: data.owner_id,
                        email: member.email,
                        role_id: role.id,
                        token_hash: tokenHash,
                        status: "PENDING",
                        expires_at: expiresAt,
                    },
                    include: {
                        workspace: true,
                        role: true,
                        inviter: true,
                    },
                });

                invitations.push({ invitation, token, account });
            }

            // le nouveau workspace devient le workspace actif de son propriétaire
            await tx.clientAccount.update({ where: { id: data.owner_id }, data: { last_workspace_id: workspace.id } });

            return { workspace, invitations };
        });

        const publicationResults = await Promise.allSettled(
            result.invitations.map(async ({ invitation, token, account }) => {
                const event = EventFactory.create(
                    ROUTING_KEYS.NOTIFICATION.EMAIL,
                    SERVICES.AUTH,
                    {
                        template: "workspace-invitation",
                        recipient: invitation.email,
                        recipient_name: account
                            ? `${account.firstname} ${account.lastname}`
                            : undefined,
                        subject: `Invitation à rejoindre le workspace ${invitation.workspace.name}`,
                        workspace_name: invitation.workspace.name,
                        inviter_name: `${invitation.inviter.firstname} ${invitation.inviter.lastname}`,
                        role_name: invitation.role.name,
                        accept_url: `${config.client_url}/accept-invitation?token=${token}`,
                        expires_at: invitation.expires_at.toISOString(),
                        invitation_id: invitation.id,
                        workspace_id: invitation.workspace_id,
                    },
                );

                await eventBus.publish(event);
            }),
        );

        publicationResults.forEach((publication, index) => {
            if (publication.status === "rejected") {
                logger.error(
                    `Impossible de publier l'événement d'invitation pour ${result.invitations[index].invitation.email}`,
                    publication.reason,
                );
            }
        });

        return {
            workspace: result.workspace,
            invitations: result.invitations.map(({ invitation }) => invitation),
            notifications: {
                published: publicationResults.filter((item) => item.status === "fulfilled").length,
                failed: publicationResults.filter((item) => item.status === "rejected").length,
            },
        };
    }

    static async createInvitation(data: WorkspaceInvitationDTO) {

        if (!data.inviter_id) throw new AppError("inviter_id requis", 400)
        if (!data.email) throw new AppError("email de reception requis", 400)
        if (!data.workspace_id) throw new AppError("worspace_id requis", 400)
        if(!data.role)  throw new AppError("role requis", 400)
        // super_admin est réservé au propriétaire : il ne s'attribue pas par invitation
        if (!["admin", "developer"].includes(data.role)) throw new AppError("Rôle non attribuable", 400)
        const workspace = await prisma.workspace.findUnique({
            where: {
                id: data.workspace_id
            }
        });

        if (!workspace) {
            throw new AppError("Workspace introuvable", 404);
        }

        const isOwner = workspace.owner_id === data.inviter_id;

        const member = await prisma.workspaceMember.findUnique({
            where: {
                workspace_id_account_id: {
                    workspace_id: data.workspace_id,
                    account_id: data.inviter_id
                }
            }
        });

        if (!isOwner && !member) {
            throw new AppError("Vous n'êtes pas membre de ce workspace", 403);
        }

        const role = await prisma.clientRole.findUnique({
            where: {
                name: data.role
            }
        });

        if (!role) {
            throw new AppError("Rôle introuvable", 404);
        }

        // --------------------------------------------------
        //    Vérifier si l'email correspond déjà
        //    à un compte client
        // --------------------------------------------------

        const account = await prisma.clientAccount.findUnique({
            where: {
                email: data.email.toLowerCase().trim()
            }
        });

        // --------------------------------------------------
        // Vérifier si le compte est déjà membre
        // --------------------------------------------------

        if (account) {

            const existingMember =
                await prisma.workspaceMember.findUnique({
                    where: {
                        workspace_id_account_id: {
                            workspace_id: data.workspace_id,
                            account_id: account.id
                        }
                    }
                });

            if (existingMember) {
                throw new AppError("Cet utilisateur est déjà membre du workspace", 409);
            }
        }

        // --------------------------------------------------
        //  Vérifier une invitation déjà en attente
        // --------------------------------------------------

        const existingInvitation =
            await prisma.workspaceInvitation.findFirst({
                where: {
                    workspace_id: data.workspace_id,
                    email: data.email.toLowerCase().trim(),
                    status: "PENDING"
                }
            });

        // --------------------------------------------------
        //  Générer le token
        // --------------------------------------------------

        const token = crypto.randomBytes(32).toString("hex");

        const tokenHash = crypto
            .createHash("sha256")
            .update(token)
            .digest("hex");

        // --------------------------------------------------
        //  Date d'expiration
        //   7 jours
        // --------------------------------------------------

        const expiresAt = new Date()
        expiresAt.setDate(
            expiresAt.getDate() + 7
        )

        // Une invitation encore valable est renouvelée (nouveau lien) au lieu
        // de bloquer l'envoi : le premier email a souvent été manqué.
        // Une invitation dont la date est dépassée est close, puis une nouvelle est créée.
        const invitationInclude = { workspace: true, role: true, inviter: true } as const
        let invitation
        let resent = false

        if (existingInvitation && existingInvitation.expires_at >= new Date()) {
            resent = true
            invitation = await prisma.workspaceInvitation.update({
                where: { id: existingInvitation.id },
                data: {
                    inviter_id: data.inviter_id,
                    role_id: role.id,
                    token_hash: tokenHash,
                    expires_at: expiresAt,
                },
                include: invitationInclude
            })
        } else {
            if (existingInvitation) {
                await prisma.workspaceInvitation.update({
                    where: { id: existingInvitation.id },
                    data: { status: "EXPIRED" }
                });
            }

            invitation = await prisma.workspaceInvitation.create({
                data: {
                    workspace_id: data.workspace_id,
                    inviter_id: data.inviter_id,
                    email: data.email.toLowerCase().trim(),
                    role_id: role.id,
                    token_hash: tokenHash,
                    status: "PENDING",
                    expires_at: expiresAt
                },
                include: invitationInclude
            });
        }

        await WorkspaceInvitaion.publishInvitationEmail(
            invitation,
            token,
            account ? `${account.firstname} ${account.lastname}` : undefined
        );

        // Le token n'est jamais renvoyé à l'inviteur : il ne doit circuler
        // que par l'email envoyé à la personne invitée.
        const { token_hash: _tokenHash, ...safeInvitation } = invitation;

        return {
            invitation: safeInvitation,
            resent
        };

    }

    /** Publie l'email d'invitation. L'échec est visible : sinon l'invité ne reçoit jamais le lien. */
    private static async publishInvitationEmail(
        invitation: {
            id: string;
            email: string;
            expires_at: Date;
            workspace_id: string;
            workspace: { name: string };
            role: { name: string };
            inviter: { firstname: string; lastname: string };
        },
        token: string,
        recipientName?: string
    ) {
        try {
            const event = EventFactory.create(
                ROUTING_KEYS.NOTIFICATION.EMAIL,
                SERVICES.AUTH,
                {
                    template: "workspace-invitation",
                    recipient: invitation.email,
                    recipient_name: recipientName,
                    subject: `Invitation à rejoindre le workspace ${invitation.workspace.name}`,
                    workspace_name: invitation.workspace.name,
                    inviter_name: `${invitation.inviter.firstname} ${invitation.inviter.lastname}`,
                    role_name: invitation.role.name,
                    accept_url: `${config.client_url}/accept-invitation?token=${token}`,
                    expires_at: invitation.expires_at.toISOString(),
                    invitation_id: invitation.id,
                    workspace_id: invitation.workspace_id
                }
            );

            await eventBus.publish(event);
        } catch (error) {
            logger.error("Impossible de publier l'événement d'invitation", error);
            throw new AppError("Impossible d'envoyer l'email d'invitation. Réessayez dans un instant.", 502);
        }
    }

    /**
     * Retrouve une invitation à partir du token reçu par email.
     * Une invitation PENDING dont la date est dépassée est marquée EXPIRED.
     */
    private static async findByToken(token: string) {
        if (!token) throw new AppError("Token d'invitation requis", 400);

        const tokenHash = crypto.createHash("sha256").update(token).digest("hex");

        const invitation = await prisma.workspaceInvitation.findUnique({
            where: { token_hash: tokenHash },
            include: {
                workspace: { select: { id: true, name: true, owner_id: true } },
                role: { select: { id: true, name: true } },
                inviter: { select: { firstname: true, lastname: true } },
            },
        });

        if (!invitation) throw new AppError("Invitation introuvable ou lien invalide", 404);

        if (invitation.status === "PENDING" && invitation.expires_at < new Date()) {
            await prisma.workspaceInvitation.update({
                where: { id: invitation.id },
                data: { status: "EXPIRED" },
            });
            invitation.status = "EXPIRED";
        }

        return invitation;
    }

    private static assertPending(status: string) {
        const messages: Record<string, string> = {
            ACCEPTED: "Cette invitation a déjà été acceptée",
            DECLINED: "Cette invitation a été refusée",
            EXPIRED: "Cette invitation a expiré",
            CANCELLED: "Cette invitation a été annulée",
        };
        if (status !== "PENDING") {
            throw new AppError(messages[status] ?? "Invitation non valide", 410);
        }
    }

    /**
     * Aperçu public d'une invitation (page /accept-invitation).
     * Le porteur du token est le destinataire de l'email : on peut lui indiquer
     * si un compte existe déjà pour son adresse.
     */
    static async getInvitationPreview(token: string) {
        const invitation = await WorkspaceInvitaion.findByToken(token);

        const account = await prisma.clientAccount.findUnique({
            where: { email: invitation.email },
            select: { id: true },
        });

        return {
            email: invitation.email,
            status: invitation.status,
            expires_at: invitation.expires_at,
            workspace: { name: invitation.workspace.name },
            role: { name: invitation.role.name },
            inviter: invitation.inviter,
            account_exists: Boolean(account),
        };
    }

    /**
     * Acceptation d'une invitation.
     * - compte existant : le token (reçu par email) prouve la possession de l'adresse ;
     * - pas de compte : création du compte avec les informations fournies.
     * Un compte peut appartenir à plusieurs workspaces (cf. workspace/current.ts).
     */
    static async acceptInvitation(token: string, data: AcceptInvitationDTO) {
        const invitation = await WorkspaceInvitaion.findByToken(token);
        WorkspaceInvitaion.assertPending(invitation.status);

        const existing = await prisma.clientAccount.findUnique({
            where: { email: invitation.email },
            include: {
                owned_workspaces: { select: { id: true } },
                workspaces: { select: { workspace_id: true } },
            },
        });

        if (existing) {
            if (existing.workspaces.some((m) => m.workspace_id === invitation.workspace_id)) {
                throw new AppError("Vous êtes déjà membre de ce workspace", 409);
            }
            if (existing.owned_workspaces.some((w) => w.id === invitation.workspace_id)) {
                throw new AppError("Vous êtes le propriétaire de ce workspace", 409);
            }
        } else {
            const errors = validateCreateUser({
                email: invitation.email,
                firstname: data.firstname?.trim() ?? "",
                lastname: data.lastname?.trim() ?? "",
                telephone: data.telephone?.trim() ?? "",
                password: data.password ?? "",
            } as CreateUserDTO);
            if (!data.password) errors.push("Mot de passe requis");
            else if (data.password.length < 8) errors.push("Mot de passe trop court (min 8 caractères)");
            if (errors.length > 0) throw new AppError(errors.join(", "), 400);
        }

        const password_hash = existing ? null : await hashPassword(data.password as string);

        const account = await prisma.$transaction(async (tx) => {
            const account = existing
                ? existing
                : await tx.clientAccount.create({
                    data: {
                        email: invitation.email,
                        firstname: (data.firstname as string).trim(),
                        lastname: (data.lastname as string).trim(),
                        telephone: (data.telephone as string).trim(),
                        password_hash,
                        is_temporary_password: false,
                        status: "ACTIVE",
                    },
                });

            // les droits proviennent du rôle d'adhésion (workspace_members), propre à ce workspace

            await tx.workspaceMember.create({
                data: {
                    workspace_id: invitation.workspace_id,
                    account_id: account.id,
                    role_id: invitation.role_id,
                },
            });

            await tx.workspaceInvitation.update({
                where: { id: invitation.id },
                data: { status: "ACCEPTED", accepted_at: new Date() },
            });

            return account;
        });

        return {
            email: account.email,
            account_created: !existing,
            workspace: { id: invitation.workspace.id, name: invitation.workspace.name },
        };
    }

    static async declineInvitation(token: string) {
        const invitation = await WorkspaceInvitaion.findByToken(token);
        WorkspaceInvitaion.assertPending(invitation.status);

        await prisma.workspaceInvitation.update({
            where: { id: invitation.id },
            data: { status: "DECLINED", declined_at: new Date() },
        });

        return { email: invitation.email, status: "DECLINED", workspace_id: invitation.workspace_id };
    }

    /**
     * Annulation d'une invitation en attente, par le propriétaire ou un membre
     * du workspace.
     */
    static async cancelInvitation(workspaceId: string, invitationId: string, requesterId: string) {
        if (!workspaceId || !invitationId) throw new AppError("workspace_id et invitation_id requis", 400);

        const invitation = await prisma.workspaceInvitation.findUnique({
            where: { id: invitationId },
            include: { workspace: { select: { owner_id: true } } },
        });

        if (!invitation || invitation.workspace_id !== workspaceId) {
            throw new AppError("Invitation introuvable", 404);
        }

        const isOwner = invitation.workspace.owner_id === requesterId;
        const member = await prisma.workspaceMember.findUnique({
            where: { workspace_id_account_id: { workspace_id: workspaceId, account_id: requesterId } },
        });

        if (!isOwner && !member) {
            throw new AppError("Vous n'êtes pas membre de ce workspace", 403);
        }

        WorkspaceInvitaion.assertPending(invitation.status);

        return await prisma.workspaceInvitation.update({
            where: { id: invitationId },
            data: { status: "CANCELLED", cancelled_at: new Date() },
            select: { id: true, email: true, status: true, cancelled_at: true },
        });
    }
}

