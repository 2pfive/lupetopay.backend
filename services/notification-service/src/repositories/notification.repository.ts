import { prisma } from "../database/prisma";
import {
    NotificationChannel,
    NotificationStatus,
} from "../generated/prisma/client";

export class NotificationRepository {

    create(data: {
        recipient: string;
        recipient_name?: string;
        subject?: string;
        content: string;
        channel: NotificationChannel;
        template_id?: string;
        metadata?: object;
        scheduled_at?: Date;
    }) {

        return prisma.notification.create({
            data,
        });

    }

    findById(id: string) {

        return prisma.notification.findUnique({

            where: { id },

            include: {
                template: true,
                logs: true,
            },

        });

    }

    findPending() {

        return prisma.notification.findMany({

            where: {

                status: NotificationStatus.PENDING,

            },

            orderBy: {

                created_at: "asc",

            },

        });

    }

    updateStatus(
        id: string,
        status: NotificationStatus,
    ) {

        return prisma.notification.update({

            where: { id },

            data: {
                status,
            },

        });

    }

    delete(id: string) {

        return prisma.notification.delete({

            where: {
                id,
            },

        });

    }

}