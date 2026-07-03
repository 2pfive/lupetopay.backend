import { prisma } from "../lib/prisma.client";
import { MerchantStatus } from "../generated/prisma/enums";
import { CreateProfilMerchantDTO } from "../dto/create-profil-merchant.dto";
import { KYCStatus, DemandeStatut } from "../generated/prisma/enums";
import { CreateKYCProfileDTO } from "../dto/create-kyc-profile.dto";
import { UploadDocumentDTO } from "../dto/upload-document.dto";

export class PartnerService {

    static async createPartner(
        dto: CreateProfilMerchantDTO
    ) {

        const partner = await prisma.profilMerchant.create({

            data: {

                clientApiId: dto.clientApiId,
                raisonSociale: dto.raisonSociale,
                secteurActivite: dto.secteurActivite,
                adresse: dto.adresseLegale,
                pays: dto.pays
            }
        });

        await prisma.demandeMarchande.create({

            data: {

                profilMerchantId: partner.id,
                statut: "INITIEE"
            }
        });

        return partner;
    }
    static async partnerExists(id: string) {

        const partner = await prisma.profilMerchant.findUnique({

            where: {
                id
            },

            select: {
                id: true
            }
        });

        return !!partner;
    }

    static async getPartnerById(id: string) {

        return await prisma.profilMerchant.findUnique({

            where: {
                id
            },

            select: {
                id: true,
                clientApiId: true,
                raisonSociale: true,
                secteurActivite: true,
                adresse: true,
                statutCompte: true,
                createdAt: true
            }
        });
    }

    static async getAllPartners(
        page: number = 1,
        limit: number = 10
    ) {

        const skip = (page - 1) * limit;

        const [partners, total] = await Promise.all([

            prisma.profilMerchant.findMany({

                skip,
                take: limit,

                orderBy: {
                    createdAt: "desc"
                },

                select: {
                    id: true,
                    clientApiId: true,
                    raisonSociale: true,
                    secteurActivite: true,
                    adresse: true,
                    statutCompte: true,
                    createdAt: true
                }
            }),

            prisma.profilMerchant.count()
        ]);

        return {
            data: partners,
            total,
            page,
            limit
        };
    }

    static async updatePartnerStatus(
        id: string,
        statutCompte: MerchantStatus
    ) {

        return await prisma.profilMerchant.update({

            where: {
                id
            },

            data: {
                statutCompte
            },

            select: {
                id: true,
                statutCompte: true,
                updatedAt: true
            }
        });
    }

    static async updateDemandeStatut(
        demandeId: string,
        statut: DemandeStatut
    ) {

        return prisma.demandeMarchande.update({

            where: {
                id: demandeId
            },

            data: {
                statut
            }
        });
    }

    static async getAllDemandes() {

        return prisma.demandeMarchande.findMany({

            include: {
                profilMerchant: true
            },

            orderBy: {
                createdAt: "desc"
            }
        });
    }

    static async createKYCProfile(
        dto: CreateKYCProfileDTO
    ) {

        return prisma.kYCProfile.create({

            data: {

                merchantId: dto.merchantId,
                profileType: dto.profileType,
                adresseLegale: dto.adresseLegale,
                pays: dto.pays
            }
        });
    }

    static async uploadDocument(
        dto: UploadDocumentDTO
    ) {

        return prisma.kYCDocument.create({

            data: {

                kycProfileId: dto.kycProfileId,
                typeDocument: dto.typeDocument,
                numeroDocument: dto.numeroDocument,
                urlDocument: dto.urlDocument,
                format: dto.format,
                taille: dto.taille
            }
        });
    }

    static async getKYCProfile(
        merchantId: string
    ) {

        return prisma.kYCProfile.findUnique({

            where: {
                merchantId
            },

            include: {
                documents: true
            }
        });
    }
}