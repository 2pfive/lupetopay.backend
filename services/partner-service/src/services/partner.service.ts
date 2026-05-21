import { prisma } from "../lib/prisma.client";

export class PartnerService {

    static async createPartner(data: any) {

        const partner = await prisma.merchant.create({
            data
        });

        return partner;
    }

    static async getPartnerById(id: string) {

        return prisma.merchant.findUnique({
            where: { id }
        });
    }

    static async partnerExists(id: string) {

    const partner = await prisma.merchant.findUnique({
        where: { id }
    });

    return !!partner;
}
}