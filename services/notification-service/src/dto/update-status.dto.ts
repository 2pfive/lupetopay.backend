import { NotificationStatus } from "../generated/prisma/client";

export interface UpdateNotificationStatusDto {
    status: NotificationStatus;

    provider?: string;

    message?: string;

    response?: Record<string, unknown>;
}