import {
    Event,
    EventBus,
    QUEUES,
    ROUTING_KEYS,
} from "@lupetopay/event-bus";

import { NotificationChannel } from "../generated/prisma/client";

import { logger } from "../config";
import { EmailService } from "../services/email.service";
import { NotificationService } from "../services/notification.service";
import { AdminAccountEmailService, type AdminAccountEmailPayload } from "../services/admin-account-email.service";
import { TemplateEngineService } from "../services/template-engine.service";
import { WorkspaceEmailService, type WorkspaceEmailPayload } from "../workspace-notifications/workspace-email.service";
import { handlePaymentEvent, PaymentEventPayload } from "../webhooks/payment-events";

export interface InvitationEmailPayload {
    template?: string;
    recipient: string;
    recipient_name?: string;
    subject?: string;
    workspace_name: string;
    inviter_name: string;
    role_name: string;
    accept_url: string;
    expires_at: string;
    invitation_id?: string;
    workspace_id?: string;
}

export interface OtpEmailPayload {
    template: "otp-code";
    recipient: string;
    recipient_name?: string;
    subject?: string;
    code: string;
    action: string;
}

const INVITATION_EMAIL_TEMPLATE = `
<html>
    <body style="margin:0;padding:0;background-color:#f4f5f7;font-family:Arial,Helvetica,sans-serif;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f4f5f7;padding:32px 16px;">
            <tr>
                <td align="center">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background-color:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e4e7ec;">
                        <tr>
                            <td style="background-color:#0b3d91;padding:24px 32px;">
                                <h1 style="margin:0;color:#ffffff;font-size:20px;">LupetoPay</h1>
                            </td>
                        </tr>
                        <tr>
                            <td style="padding:32px;">
                                <h2 style="margin:0 0 16px;color:#101828;font-size:18px;">
                                    Invitation à rejoindre un workspace
                                </h2>
                                <p style="margin:0 0 16px;color:#475467;font-size:15px;line-height:1.6;">
                                    Bonjour {{recipient_name}},
                                </p>
                                <p style="margin:0 0 16px;color:#475467;font-size:15px;line-height:1.6;">
                                    <strong>{{inviter_name}}</strong> vous invite à rejoindre le workspace
                                    <strong>{{workspace_name}}</strong> avec le rôle
                                    <strong>{{role_name}}</strong>.
                                </p>
                                <p style="margin:0 0 24px;color:#475467;font-size:15px;line-height:1.6;">
                                    Cliquez sur le bouton ci-dessous pour accepter l'invitation.
                                    Ce lien expire le {{expires_at}}.
                                </p>
                                <table role="presentation" cellpadding="0" cellspacing="0">
                                    <tr>
                                        <td style="background-color:#0b3d91;border-radius:8px;">
                                            <a href="{{accept_url}}" style="display:inline-block;padding:12px 24px;color:#ffffff;text-decoration:none;font-size:15px;font-weight:bold;">
                                                Accepter l'invitation
                                            </a>
                                        </td>
                                    </tr>
                                </table>
                            </td>
                        </tr>
                        <tr>
                            <td style="padding:16px 32px;background-color:#f8f9fc;color:#98a2b3;font-size:12px;">
                                Si vous n'êtes pas à l'origine de cette demande, ignorez cet email.
                            </td>
                        </tr>
                    </table>
                </td>
            </tr>
        </table>
    </body>
</html>
`;

const OTP_EMAIL_TEMPLATE = `
<html>
    <body style="margin:0;padding:32px 16px;background-color:#f4f5f7;font-family:Arial,Helvetica,sans-serif;">
        <div style="max-width:560px;margin:0 auto;background-color:#ffffff;border-radius:12px;border:1px solid #e4e7ec;padding:32px;color:#475467;font-size:15px;line-height:1.6;">
            <h2 style="margin:0 0 16px;color:#101828;font-size:18px;">Code de vérification</h2>
            <p>Bonjour {{recipient_name}},</p>
            <p>Saisissez ce code pour {{action}} :</p>
            <p style="font-size:28px;font-weight:bold;letter-spacing:8px;color:#101828;">{{code}}</p>
            <p>Il expire dans 10 minutes. Si vous n'êtes pas à l'origine de cette demande, changez votre mot de passe.</p>
        </div>
    </body>
</html>
`;

export interface PasswordResetEmailPayload {
    template: "password-reset";
    recipient: string;
    recipient_name?: string;
    subject?: string;
    reset_url: string;
    expires_in_minutes: number;
}

const PASSWORD_RESET_EMAIL_TEMPLATE = `
<html>
    <body style="margin:0;padding:32px 16px;background-color:#f4f5f7;font-family:Arial,Helvetica,sans-serif;">
        <div style="max-width:560px;margin:0 auto;background-color:#ffffff;border-radius:12px;border:1px solid #e4e7ec;padding:32px;color:#475467;font-size:15px;line-height:1.6;">
            <h2 style="margin:0 0 16px;color:#101828;font-size:18px;">Réinitialisation du mot de passe</h2>
            <p>Bonjour {{recipient_name}},</p>
            <p>Une réinitialisation du mot de passe de votre compte LupétoPay a été demandée.</p>
            <p><a href="{{reset_url}}" style="display:inline-block;padding:12px 24px;border-radius:8px;background-color:#0b3d91;color:#ffffff;text-decoration:none;font-weight:bold;">Choisir un nouveau mot de passe</a></p>
            <p>Ce lien ne sert qu'une fois et expire dans {{expires_in_minutes}} minutes.</p>
            <p>Si vous n'êtes pas à l'origine de cette demande, ignorez cet email : votre mot de passe reste inchangé.</p>
        </div>
    </body>
</html>
`;

const escapeHtml = (value: string) =>
    value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export class NotificationConsumer {
    private readonly emailService = new EmailService();
    private readonly notificationService = new NotificationService();
    private readonly templateEngine = new TemplateEngineService();
    private readonly workspaceEmail = new WorkspaceEmailService();
    private readonly adminAccountEmail = new AdminAccountEmailService();

    /**
     * Une seule souscription à la file : deux abonnés d'une même file se partageraient les messages.
     * Chaque message est aiguillé selon son type.
     */
    async start(eventBus: EventBus): Promise<void> {
        await eventBus.subscribe<unknown>(
            QUEUES.NOTIFICATION,
            ROUTING_KEYS.NOTIFICATION.EMAIL,
            async (event) => {
                if (event.type === ROUTING_KEYS.PAYMENT.COMPLETED || event.type === ROUTING_KEYS.PAYMENT.FAILED) {
                    await handlePaymentEvent(event.payload as PaymentEventPayload);
                    return;
                }
                await this.handleEmail(event as Event<InvitationEmailPayload>);
            },
        );
    }

    private async sendOtpEmail(payload: OtpEmailPayload): Promise<void> {
        const subject = payload.subject || "Votre code de vérification";
        const render = (code: string) =>
            this.templateEngine.render(OTP_EMAIL_TEMPLATE, {
                recipient_name: escapeHtml(payload.recipient_name || payload.recipient),
                action: escapeHtml(payload.action),
                code,
            });

        // le code n'est jamais conservé en base
        const notification = await this.notificationService.create({
            recipient: payload.recipient,
            recipientName: payload.recipient_name,
            subject,
            content: render("******"),
            channel: NotificationChannel.EMAIL,
            metadata: { template: "otp-code" },
        });

        try {
            await this.emailService.send(payload.recipient, subject, render(payload.code));
            await this.notificationService.updateStatus(notification.id, { status: "SENT", provider: "smtp" });
        } catch (error) {
            await this.notificationService.updateStatus(notification.id, {
                status: "FAILED",
                provider: "smtp",
                message: error instanceof Error ? error.message : String(error),
            });
            logger.error(error, "Échec de l'envoi du code de vérification");
            throw error;
        }
    }

    private async sendPasswordResetEmail(payload: PasswordResetEmailPayload): Promise<void> {
        const subject = payload.subject || "Réinitialisation de votre mot de passe";
        const render = (url: string) =>
            this.templateEngine.render(PASSWORD_RESET_EMAIL_TEMPLATE, {
                recipient_name: escapeHtml(payload.recipient_name || payload.recipient),
                reset_url: escapeHtml(url),
                expires_in_minutes: String(payload.expires_in_minutes),
            });

        // le lien n'est jamais conservé en base
        const notification = await this.notificationService.create({
            recipient: payload.recipient,
            recipientName: payload.recipient_name,
            subject,
            content: render("#"),
            channel: NotificationChannel.EMAIL,
            metadata: { template: "password-reset" },
        });

        try {
            await this.emailService.send(payload.recipient, subject, render(payload.reset_url));
            await this.notificationService.updateStatus(notification.id, { status: "SENT", provider: "smtp" });
        } catch (error) {
            await this.notificationService.updateStatus(notification.id, {
                status: "FAILED",
                provider: "smtp",
                message: error instanceof Error ? error.message : String(error),
            });
            logger.error(error, "Échec de l'envoi du lien de réinitialisation");
            throw error;
        }
    }

    private async handleEmail(
        event: Event<InvitationEmailPayload>,
    ): Promise<void> {
        if (event.type !== ROUTING_KEYS.NOTIFICATION.EMAIL) {
            return;
        }

        const payload = event.payload;

        if (payload?.template === "workspace-notification") {
            await this.workspaceEmail.send(payload as unknown as WorkspaceEmailPayload);
            return;
        }

        if (payload?.template === "admin-account") {
            await this.adminAccountEmail.send(payload as unknown as AdminAccountEmailPayload);
            return;
        }

        if (payload?.template === "otp-code") {
            await this.sendOtpEmail(payload as unknown as OtpEmailPayload);
            return;
        }

        if (payload?.template === "password-reset") {
            await this.sendPasswordResetEmail(payload as unknown as PasswordResetEmailPayload);
            return;
        }

        if (!payload?.recipient || !payload?.accept_url) {
            throw new Error(
                "Payload d'invitation invalide : recipient et accept_url sont requis",
            );
        }

        const subject =
            payload.subject ||
            `Invitation à rejoindre le workspace ${payload.workspace_name}`;

        const html = this.templateEngine.render(
            INVITATION_EMAIL_TEMPLATE,
            {
                recipient_name: payload.recipient_name || payload.recipient,
                workspace_name: payload.workspace_name,
                inviter_name: payload.inviter_name,
                role_name: payload.role_name,
                accept_url: payload.accept_url,
                expires_at: new Date(payload.expires_at).toLocaleDateString(
                    "fr-FR",
                ),
            },
        );

        const notification = await this.notificationService.create({
            recipient: payload.recipient,
            recipientName: payload.recipient_name,
            subject,
            content: html,
            channel: NotificationChannel.EMAIL,
            metadata: { ...payload },
        });

        try {
            await this.emailService.send(
                payload.recipient,
                subject,
                html,
            );

            await this.notificationService.updateStatus(
                notification.id,
                {
                    status: "SENT",
                    provider: "smtp",
                },
            );

            logger.info({
                msg: "Email d'invitation envoyé",
                recipient: payload.recipient,
                invitation_id: payload.invitation_id,
            });
        } catch (error) {
            await this.notificationService.updateStatus(
                notification.id,
                {
                    status: "FAILED",
                    provider: "smtp",
                    message:
                        error instanceof Error
                            ? error.message
                            : String(error),
                },
            );

            logger.error(
                error,
                "Échec de l'envoi de l'email d'invitation",
            );

            throw error;
        }
    }
}
