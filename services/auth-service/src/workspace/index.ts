import { CreateWorkspaceWithMembersDTO, WorkspaceInvitationDTO } from "../types";
import { prisma } from "../lib/prisma.client";
import crypto from "crypto"
import { EventFactory, ROUTING_KEYS, SERVICES } from "@lupetopay/event-bus";
import { config, eventBus } from "../config/config";
import { logger } from "../lib/helper";
import { AppError } from "@app/shared";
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

            const existingWorkspace = await tx.workspace.findFirst({
                where: { owner_id: data.owner_id },
            });

            if (existingWorkspace) {
                throw new AppError("User already owner of an existing workspace", 400);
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
        const workspace = await prisma.workspace.findUnique({
            where: {
                id: data.workspace_id
            }
        });

        if (!workspace) {
            throw new Error("Workspace introuvable");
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
            throw new Error(
                "Vous n'êtes pas membre de ce workspace"
            );
        }

        const role = await prisma.clientRole.findUnique({
            where: {
                name: data.role
            }
        });

        if (!role) {
            throw new Error("Rôle introuvable");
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
                throw new Error(
                    "Cet utilisateur est déjà membre du workspace"
                );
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

        if (existingInvitation) {
            throw new Error(
                "Une invitation est déjà en attente pour cette adresse email"
            );
        }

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

        const invitation =
            await prisma.workspaceInvitation.create({
                data: {
                    workspace_id: data.workspace_id,
                    inviter_id: data.inviter_id,
                    email: data.email.toLowerCase().trim(),
                    role_id: role.id,
                    token_hash: tokenHash,
                    status: "PENDING",
                    expires_at: expiresAt
                },
                include: {
                    workspace: true,
                    role: true,
                    inviter: true
                }
            });

        // --------------------------------------------------
        //  Publier l'événement de notification
        //  pour que le notification-service envoie un email
        // --------------------------------------------------

        try {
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
                    workspace_id: invitation.workspace_id
                }
            );

            await eventBus.publish(event);
        } catch (error) {
            logger.error(
                "Impossible de publier l'événement d'invitation",
                error
            );
        }

        return {
            invitation,
            token
        };

    }
}
