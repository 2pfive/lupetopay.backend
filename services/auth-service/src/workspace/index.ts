import { WorkspaceInvitationDTO } from "../types";
import { prisma } from "../lib/prisma.client";
import crypto from "crypto"
import { EventFactory, ROUTING_KEYS, SERVICES } from "@lupetopay/event-bus";
import { config, eventBus } from "../config/config";
import { logger } from "../lib/helper";
import { AppError } from "@app/shared";

export class WorkspaceInvitaion {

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