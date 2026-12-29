import { NotificationChannel } from "../generated/prisma/client";
import { logger } from "../config";
import { EmailService } from "../services/email.service";
import { NotificationService } from "../services/notification.service";
import { TemplateEngineService } from "../services/template-engine.service";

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

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** E-mail d'une notification de workspace, avec trace de l'envoi dans le journal du service. */
export class WorkspaceEmailService {
    private readonly emailService = new EmailService();
    private readonly notificationService = new NotificationService();
    private readonly templateEngine = new TemplateEngineService();

    async send(payload: WorkspaceEmailPayload): Promise<void> {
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
}
