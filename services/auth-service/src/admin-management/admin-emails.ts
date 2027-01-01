import { EventFactory, ROUTING_KEYS, SERVICES } from "@lupetopay/event-bus";
import { config, eventBus } from "../config/config";
import { logger } from "../lib/helper";
import { prisma } from "../lib/prisma.client";

const ROLE_LABELS: Record<string, string> = {
    super_admin: "Super administrateur", admin: "Administrateur", support: "Support", auditor: "Auditeur",
};

interface AdminRecipient { email: string; firstname: string; lastname: string }

/**
 * Prévient un administrateur par e-mail. L'action est déjà enregistrée : une panne du bus ne
 * l'annule pas. Retourne false si l'e-mail n'a pas pu être confié au service de notification.
 */
async function publish(admin: AdminRecipient, content: Record<string, unknown>): Promise<boolean> {
    try {
        await eventBus.publish(EventFactory.create(ROUTING_KEYS.NOTIFICATION.EMAIL, SERVICES.AUTH, {
            template: "admin-account",
            recipient: admin.email,
            recipient_name: `${admin.firstname} ${admin.lastname}`,
            ...content,
        }));
        return true;
    } catch (error) {
        logger.error(`E-mail administrateur non envoyé (${content.event}) : ${(error as Error).message}`);
        return false;
    }
}

/** Le mot de passe temporaire n'est jamais écrit dans l'e-mail : le créateur du compte le transmet lui-même. */
export async function emailAdminCreated(admin: AdminRecipient, role: string | undefined, temporaryPassword: boolean, actorId?: string) {
    const actor = actorId
        ? await prisma.adminAccount.findUnique({ where: { id: actorId }, select: { firstname: true, lastname: true } }).catch(() => null)
        : null;
    return publish(admin, {
        event: "created",
        role_label: ROLE_LABELS[role ?? ""] ?? role ?? "Administrateur",
        actor_name: actor ? `${actor.firstname} ${actor.lastname}` : null,
        has_temporary_password: temporaryPassword,
        login_url: new URL("/login", config.admin_url).toString(),
    });
}

const STATUS_EVENTS: Record<string, string> = { ACTIVE: "reactivated", SUSPENDED: "suspended", INACTIVE: "disabled" };

/** Tout changement de statut donne lieu à un e-mail ; réappliquer le même statut n'en envoie pas. */
export async function emailAdminStatusChanged(admin: AdminRecipient, before: string, after: string) {
    if (before === after || !STATUS_EVENTS[after]) return;
    await publish(admin, {
        event: STATUS_EVENTS[after],
        login_url: new URL("/login", config.admin_url).toString(),
    });
}
