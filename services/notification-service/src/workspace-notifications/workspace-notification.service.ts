import { logger, services } from "../config";
import { prisma } from "../database/prisma";
import { getWorkspaceContext } from "./auth.client";
import { CATEGORIES, isCategory } from "./categories";
import { HttpError } from "./http-error";
import { WorkspaceEmailService } from "./workspace-email.service";

export interface PublishInput {
    workspace_id: string;
    category: string;
    title: string;
    message: string;
    /** Chemin interne du dashboard. */
    link?: string;
    /** Comptes concernés, notifiés même si la catégorie n'est pas partagée. */
    recipients?: string[];
    /** Faux : notification dans le dashboard uniquement, sans e-mail (défaut : e-mail envoyé). */
    email?: boolean;
}

const emails = new WorkspaceEmailService();

export class WorkspaceNotificationService {

    /** Le propriétaire reçoit tout ; les autres membres seulement les catégories partagées. */
    static async publish(input: PublishInput) {
        const { workspace_id, category, title, message, link } = input;
        if (!workspace_id || !title || !message || !isCategory(category)) {
            throw new HttpError("workspace_id, category, title et message requis", 400);
        }

        const workspace = await getWorkspaceContext(workspace_id);

        const setting = await prisma.notificationSetting.findUnique({
            where: { workspace_id_category: { workspace_id, category } },
        });
        const shared = setting?.shared ?? CATEGORIES[category].shared;

        const inWorkspace = new Set(workspace.member_ids);
        const targets = new Set([
            workspace.owner_id,
            ...(input.recipients ?? []).filter((id) => inWorkspace.has(id)),
            ...(shared ? inWorkspace : []),
        ]);

        const notification = await prisma.workspaceNotification.create({
            data: {
                workspace_id, category, title, message, link,
                recipients: { create: [...targets].map((account_id) => ({ account_id })) },
            },
        });

        if (input.email !== false) {
            await this.sendEmails(workspace, targets, input).catch((error) =>
                logger.error(error, "Impossible d'envoyer les e-mails de notification"),
            );
        }

        return { id: notification.id, recipients: targets.size };
    }

    private static async sendEmails(
        workspace: Awaited<ReturnType<typeof getWorkspaceContext>>,
        targets: Set<string>,
        input: PublishInput,
    ) {
        const accounts = workspace.accounts.filter((account) => targets.has(account.id) && account.status === "ACTIVE");
        await Promise.allSettled(accounts.map((account) => emails.send({
            template: "workspace-notification",
            recipient: account.email,
            recipient_name: `${account.firstname} ${account.lastname}`,
            subject: `[${workspace.name}] ${input.title}`,
            title: input.title,
            message: input.message,
            action_url: `${services.clientUrl}${input.link ?? "/dashboard/notifications"}`,
        })));
    }

    static async list(workspaceId: string, accountId: string, page = 1, pageSize = 20) {
        const where = { account_id: accountId, notification: { workspace_id: workspaceId } };

        const [rows, total, unread] = await Promise.all([
            prisma.notificationRecipient.findMany({
                where,
                include: { notification: true },
                orderBy: { notification: { created_at: "desc" } },
                skip: (page - 1) * pageSize,
                take: pageSize,
            }),
            prisma.notificationRecipient.count({ where }),
            prisma.notificationRecipient.count({ where: { ...where, read_at: null } }),
        ]);

        return {
            items: rows.map(({ notification, read_at }) => ({ ...notification, read: read_at !== null })),
            total, unread, page, page_size: pageSize,
        };
    }

    /** Sans id : marque tout comme lu. */
    static async markRead(accountId: string, notificationId?: string) {
        const { count } = await prisma.notificationRecipient.updateMany({
            where: { account_id: accountId, read_at: null, ...(notificationId && { notification_id: notificationId }) },
            data: { read_at: new Date() },
        });
        return { updated: count };
    }

    /** Supprime la notification de la liste du compte uniquement (les autres destinataires la gardent). */
    static async deleteOne(accountId: string, notificationId: string) {
        const { count } = await prisma.notificationRecipient.deleteMany({
            where: { account_id: accountId, notification_id: notificationId },
        });
        if (!count) throw new HttpError("Notification introuvable", 404);
        return { deleted: true };
    }

    static async getSettings(workspaceId: string, accountId: string) {
        const [workspace, saved] = await Promise.all([
            getWorkspaceContext(workspaceId),
            prisma.notificationSetting.findMany({ where: { workspace_id: workspaceId } }),
        ]);
        return {
            editable: workspace.owner_id === accountId,
            categories: Object.entries(CATEGORIES).map(([category, { label, shared }]) => ({
                category,
                label,
                shared: saved.find((s) => s.category === category)?.shared ?? shared,
            })),
        };
    }

    static async updateSetting(workspaceId: string, accountId: string, category: string, shared: boolean) {
        const workspace = await getWorkspaceContext(workspaceId);
        if (workspace.owner_id !== accountId) {
            throw new HttpError("Vous n'êtes pas autorisé à effectuer cette opération", 403);
        }
        if (!isCategory(category)) throw new HttpError("Catégorie inconnue", 400);

        await prisma.notificationSetting.upsert({
            where: { workspace_id_category: { workspace_id: workspaceId, category } },
            create: { workspace_id: workspaceId, category, shared },
            update: { shared },
        });
        return { category, shared };
    }
}
