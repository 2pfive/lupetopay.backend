import { prisma } from "../lib/prisma.client";
import { MerchantStatus } from "@prisma/client";

export class PartnerService {

    static async createPartner(data: any) {

        return await prisma.merchant.create({
            data
        });
    }
    static async partnerExists(id: string) {

    const partner = await prisma.merchant.findUnique({
        where: {
            id
        }
    });

    return !!partner;
}

    static async getPartnerById(id: string) {

        return await prisma.merchant.findUnique({
            where: {
                id
            }
        });
    }

    static async getAllPartners() {

        return await prisma.merchant.findMany({
            orderBy: {
                createdAt: "desc"
            }
        });
    }
    static async updatePartnerStatus(
    id: string,
    statutCompte: MerchantStatus
) {

    return await prisma.merchant.update({
        where: {
            id
        },
        data: {
            statutCompte
        }
    });
   }
}