import { NotificationChannel } from "../generated/prisma/client";

export interface CreateNotificationDto {
    recipient: string;
    recipientName?: string;

    subject?: string;

    content: string;

    channel: NotificationChannel;

    templateId?: string;

    metadata?: Record<string, unknown>;

    scheduledAt?: Date;
}