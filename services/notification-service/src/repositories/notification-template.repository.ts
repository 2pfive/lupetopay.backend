import { prisma } from "../database/prisma";

export class NotificationTemplateRepository {

    create(data: {

        name: string;

        code: string;

        subject?: string;

        content: string;

    }) {

        return prisma.notificationTemplate.create({

            data,

        });

    }

    findByCode(code: string) {

        return prisma.notificationTemplate.findUnique({

            where: {

                code,

            },

        });

    }

    findAll() {

        return prisma.notificationTemplate.findMany({

            orderBy: {

                name: "asc",

            },

        });

    }

}