import { EventFactory, ROUTING_KEYS, SERVICES } from "@lupetopay/event-bus";
import { AppError } from "@app/shared";
import { config, eventBus } from "../config/config";
import { prisma } from "../lib/prisma.client";
import { logger } from "../lib/helper";
import { AuthService } from "../auth.services";

/** Catégories et partage par défaut avec les membres du workspace. */
export const CATEGORIES = {
    PRODUCTION_REQUEST: { label: "Demandes de mise en production", shared: false },
    APP_DELETION: { label: "Suppression d'applications", shared: true },
    KYC: { label: "Dossier marchand et KYC", shared: false },
    PAYMENT: { label: "Paiements", shared: false },
} as const;

export type Category = keyof typeof CATEGORIES;

const isCategory = (value: string): value is Category => value in CATEGORIES;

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

export class WorkspaceNotificationService {

    /** Le propriétaire reçoit tout ; les autres membres seulement les catégories partagées. */
    static async publish(input: PublishInput) {
        const { workspace_id, category, title, message, link } = input;
        if (!workspace_id || !title || !message || !isCategory(category)) {
            throw new AppError("workspace_id, category, title et message requis", 400);
        }

        const workspace = await prisma.workspace.findUnique({
            where: { id: workspace_id },
            select: { name: true, owner_id: true, members: { select: { account_id: true } } },
        });
        if (!workspace) throw new AppError("Workspace introuvable", 404);

        const setting = await prisma.notificationSetting.findUnique({
            where: { workspace_id_category: { workspace_id, category } },
        });
        const shared = setting?.shared ?? CATEGORIES[category].shared;

        const inWorkspace = new Set([workspace.owner_id, ...workspace.members.map((m) => m.account_id)]);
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
            await this.sendEmails([...targets], workspace.name, input).catch((error) =>
                logger.error("Impossible d'envoyer les e-mails de notification", error),
            );
        }

        return { id: notification.id, recipients: targets.size };
    }

    private static async sendEmails(accountIds: string[], workspaceName: string, input: PublishInput) {
        const accounts = await prisma.clientAccount.findMany({
            where: { id: { in: accountIds }, status: "ACTIVE" },
            select: { email: true, firstname: true, lastname: true },
        });
        await Promise.all(accounts.map((account) =>
            eventBus.publish(EventFactory.create(ROUTING_KEYS.NOTIFICATION.EMAIL, SERVICES.AUTH, {
                template: "workspace-notification",
                recipient: account.email,
                recipient_name: `${account.firstname} ${account.lastname}`,
                subject: `[${workspaceName}] ${input.title}`,
                title: input.title,
                message: input.message,
                action_url: `${config.client_url}${input.link ?? "/dashboard/notifications"}`,
            })),
        ));
    }

    private static async currentWorkspace(accountId: string) {
        const workspace = await AuthService.resolveUserWorkspace(accountId);
        if (!workspace) throw new AppError("Aucun workspace", 404);
        return workspace;
    }

    static async list(accountId: string, page = 1, pageSize = 20) {
        const workspace = await this.currentWorkspace(accountId);
        const where = { account_id: accountId, notification: { workspace_id: workspace.id } };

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
        if (!count) throw new AppError("Notification introuvable", 404);
        return { deleted: true };
    }

    static async getSettings(accountId: string) {
        const workspace = await this.currentWorkspace(accountId);
        const saved = await prisma.notificationSetting.findMany({ where: { workspace_id: workspace.id } });
        return {
            editable: workspace.membership === "owner",
            categories: Object.entries(CATEGORIES).map(([category, { label, shared }]) => ({
                category,
                label,
                shared: saved.find((s) => s.category === category)?.shared ?? shared,
            })),
        };
    }

    static async updateSetting(accountId: string, category: string, shared: boolean) {
        const workspace = await this.currentWorkspace(accountId);
        if (workspace.membership !== "owner") {
            throw new AppError("Vous n'êtes pas autorisé à effectuer cette opération", 403);
        }
        if (!isCategory(category)) throw new AppError("Catégorie inconnue", 400);

        await prisma.notificationSetting.upsert({
            where: { workspace_id_category: { workspace_id: workspace.id, category } },
            create: { workspace_id: workspace.id, category, shared },
            update: { shared },
        });
        return { category, shared };
    }
}
