import { smtpTransporter } from "../config/smtp";

export class EmailService {
    async verify(): Promise<void> {
        await smtpTransporter.verify();
    }

    async send(
        recipient: string,
        subject: string,
        html: string,
    ): Promise<void> {
        await smtpTransporter.sendMail({
            from: process.env.SMTP_FROM,
            to: recipient,
            subject,
            html,
        });
    }
}