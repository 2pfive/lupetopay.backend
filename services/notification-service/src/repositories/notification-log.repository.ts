import { prisma } from "../database/prisma";
import { NotificationStatus } from "../generated/prisma/client";

export class NotificationLogRepository {

    create(data: {

        notification_id: string;

        status: NotificationStatus;

        provider?: string;

        message?: string;

        response?: object;

    }) {

        return prisma.notificationLog.create({

            data,

        });

    }

    findByNotification(notificationId: string) {

        return prisma.notificationLog.findMany({

            where: {

                notification_id: notificationId,

            },

            orderBy: {

                created_at: "desc",

            },

        });

    }

}