import { Notification } from "../generated/prisma/client";

import { CreateNotificationDto } from "../dto/create-notification.dto";
import { UpdateNotificationStatusDto } from "../dto/update-status.dto";

import { NotificationRepository } from "../repositories/notification.repository";
import { NotificationLogRepository } from "../repositories/notification-log.repository";

export class NotificationService {
    private readonly notificationRepository = new NotificationRepository();

    private readonly notificationLogRepository =
        new NotificationLogRepository();

    async create(
        dto: CreateNotificationDto,
    ): Promise<Notification> {
        return this.notificationRepository.create({
            recipient: dto.recipient,
            recipient_name: dto.recipientName,
            subject: dto.subject,
            content: dto.content,
            channel: dto.channel,
            template_id: dto.templateId,
            metadata: dto.metadata,
            scheduled_at: dto.scheduledAt,
        });
    }

    async getById(id: string): Promise<Notification | null> {
        return this.notificationRepository.findById(id);
    }

    async getPending(): Promise<Notification[]> {
        return this.notificationRepository.findPending();
    }

    async updateStatus(
        id: string,
        dto: UpdateNotificationStatusDto,
    ): Promise<Notification | null> {
        await this.notificationRepository.updateStatus(
            id,
            dto.status,
        );

        await this.notificationLogRepository.create({
            notification_id: id,
            status: dto.status,
            provider: dto.provider,
            message: dto.message,
            response: dto.response,
        });

        return this.notificationRepository.findById(id);
    }

    async delete(id: string): Promise<Notification> {
        return this.notificationRepository.delete(id);
    }
}