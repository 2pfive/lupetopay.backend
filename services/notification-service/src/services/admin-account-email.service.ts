import { NotificationChannel } from "../generated/prisma/client";
import { logger } from "../config";
import { EmailService } from "./email.service";
import { NotificationService } from "./notification.service";

export interface AdminAccountEmailPayload {
    template: "admin-account";
    event: "created" | "suspended" | "disabled" | "reactivated";
    recipient: string;
    recipient_name?: string;
    role_label?: string;
    actor_name?: string | null;
    has_temporary_password?: boolean;
    login_url?: string;
}

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const page = (title: string, recipient: string, body: string) => `
<html>
    <body style="margin:0;padding:32px 16px;background-color:#f4f5f7;font-family:Arial,Helvetica,sans-serif;">
        <div style="max-width:560px;margin:0 auto;background-color:#ffffff;border-radius:12px;border:1px solid #e4e7ec;padding:32px;color:#475467;font-size:15px;line-height:1.6;">
            <h2 style="margin:0 0 16px;color:#101828;font-size:18px;">${title}</h2>
            <p>Bonjour ${escapeHtml(recipient)},</p>
            ${body}
        </div>
    </body>
</html>
`;

const loginButton = (url?: string) =>
    `<p><a href="${escapeHtml(url ?? "")}" style="display:inline-block;padding:12px 24px;border-radius:8px;background-color:#0b3d91;color:#ffffff;text-decoration:none;font-weight:bold;">Se connecter</a></p>`;

export function adminAccountEmail(payload: AdminAccountEmailPayload): { subject: string; html: string } {
    const name = payload.recipient_name || payload.recipient;

    if (payload.event === "created") {
        const author = payload.actor_name ? `<strong>${escapeHtml(payload.actor_name)}</strong> vous a créé un compte` : "Un compte vous a été créé";
        const password = payload.has_temporary_password
            ? `<p>Un mot de passe temporaire a été généré : ${payload.actor_name ? escapeHtml(payload.actor_name) : "la personne qui a créé votre compte"} vous le transmettra séparément. Vous devrez le remplacer à votre première connexion.</p>`
            : "<p>Connectez-vous avec le mot de passe qui vous a été communiqué.</p>";
        return {
            subject: "Votre compte administrateur LupétoPay",
            html: page("Bienvenue dans l'administration LupétoPay", name, `
            <p>${author} sur la console d'administration LupétoPay, avec le rôle <strong>${escapeHtml(payload.role_label ?? "Administrateur")}</strong>.</p>
            <p>Votre identifiant : <strong>${escapeHtml(payload.recipient)}</strong></p>
            ${password}
            ${loginButton(payload.login_url)}
            <p>Si vous n'attendiez pas ce compte, ignorez cet e-mail et prévenez l'équipe LupétoPay.</p>`),
        };
    }

    if (payload.event === "reactivated") {
        return {
            subject: "Votre compte administrateur LupétoPay a été réactivé",
            html: page("Compte administrateur réactivé", name, `
            <p>Votre compte administrateur LupétoPay (<strong>${escapeHtml(payload.recipient)}</strong>) a été réactivé.</p>
            <p>Vous pouvez de nouveau vous connecter à la console d'administration avec vos identifiants habituels.</p>
            ${loginButton(payload.login_url)}`),
        };
    }

    const state = payload.event === "suspended" ? "suspendu" : "désactivé";
    return {
        subject: `Votre compte administrateur LupétoPay a été ${state}`,
        html: page(`Compte administrateur ${state}`, name, `
            <p>Votre compte administrateur LupétoPay (<strong>${escapeHtml(payload.recipient)}</strong>) a été ${state}.</p>
            <p>Vous ne pouvez plus vous connecter à la console d'administration, et vos sessions ouvertes prennent fin sous 15 minutes au plus.</p>
            <p>Si vous pensez qu'il s'agit d'une erreur, contactez un super administrateur.</p>`),
    };
}

/** E-mails de compte des administrateurs de la console, avec trace de l'envoi dans le journal du service. */
export class AdminAccountEmailService {
    private readonly emailService = new EmailService();
    private readonly notificationService = new NotificationService();

    async send(payload: AdminAccountEmailPayload): Promise<void> {
        if (!payload.recipient || !["created", "suspended", "disabled", "reactivated"].includes(payload.event)) {
            throw new Error("Payload admin-account invalide : recipient et event sont requis");
        }
        const { subject, html } = adminAccountEmail(payload);
        const notification = await this.notificationService.create({
            recipient: payload.recipient,
            recipientName: payload.recipient_name,
            subject,
            content: html,
            channel: NotificationChannel.EMAIL,
            metadata: { template: "admin-account", event: payload.event },
        });

        try {
            await this.emailService.send(payload.recipient, subject, html);
            await this.notificationService.updateStatus(notification.id, { status: "SENT", provider: "smtp" });
        } catch (error) {
            await this.notificationService.updateStatus(notification.id, {
                status: "FAILED",
                provider: "smtp",
                message: error instanceof Error ? error.message : String(error),
            });
            logger.error(error, "Échec de l'envoi de l'e-mail de compte administrateur");
            throw error;
        }
    }
}
