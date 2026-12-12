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
import { TemplateEngineService } from "../services/template-engine.service";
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

const WORKSPACE_EMAIL_TEMPLATE = `
<html>
    <body style="margin:0;padding:32px 16px;background-color:#f4f5f7;font-family:Arial,Helvetica,sans-serif;">
        <div style="max-width:560px;margin:0 auto;background-color:#ffffff;border-radius:12px;border:1px solid #e4e7ec;padding:32px;color:#475467;font-size:15px;line-height:1.6;">
            <h2 style="margin:0 0 16px;color:#101828;font-size:18px;">{{title}}</h2>
            <p>Bonjour {{recipient_name}},</p>
            <p>{{message}}</p>
            <p><a href="{{action_url}}" style="display:inline-block;padding:12px 24px;background-color:#0b3d91;border-radius:8px;color:#ffffff;text-decoration:none;font-weight:bold;">Voir dans LupétoPay</a></p>
        </div>
    </body>
</html>
`;

export interface WorkspaceEmailPayload {
    template: "workspace-notification";
    recipient: string;
    recipient_name?: string;
    subject: string;
    title: string;
    message: string;
    action_url: string;
}

const escapeHtml = (value: string) =>
    value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export class NotificationConsumer {
    private readonly emailService = new EmailService();
    private readonly notificationService = new NotificationService();
    private readonly templateEngine = new TemplateEngineService();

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

    private async sendWorkspaceEmail(payload: WorkspaceEmailPayload): Promise<void> {
        const html = this.templateEngine.render(WORKSPACE_EMAIL_TEMPLATE, {
            title: escapeHtml(payload.title),
            recipient_name: escapeHtml(payload.recipient_name || payload.recipient),
            message: escapeHtml(payload.message),
            action_url: escapeHtml(payload.action_url),
        });

        const notification = await this.notificationService.create({
            recipient: payload.recipient,
            recipientName: payload.recipient_name,
            subject: payload.subject,
            content: html,
            channel: NotificationChannel.EMAIL,
            metadata: { template: "workspace-notification" },
        });

        try {
            await this.emailService.send(payload.recipient, payload.subject, html);
            await this.notificationService.updateStatus(notification.id, { status: "SENT", provider: "smtp" });
        } catch (error) {
            await this.notificationService.updateStatus(notification.id, {
                status: "FAILED",
                provider: "smtp",
                message: error instanceof Error ? error.message : String(error),
            });
            logger.error(error, "Échec de l'envoi de la notification par e-mail");
            throw error;
        }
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

    private async handleEmail(
        event: Event<InvitationEmailPayload>,
    ): Promise<void> {
        if (event.type !== ROUTING_KEYS.NOTIFICATION.EMAIL) {
            return;
        }

        const payload = event.payload;

        if (payload?.template === "workspace-notification") {
            await this.sendWorkspaceEmail(payload as unknown as WorkspaceEmailPayload);
            return;
        }

        if (payload?.template === "otp-code") {
            await this.sendOtpEmail(payload as unknown as OtpEmailPayload);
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
