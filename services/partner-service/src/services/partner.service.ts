import { prisma } from "../lib/prisma.client";
import { AppError } from "@app/shared";
import { CreateProfilMerchantDTO } from "../dto/create-profil-merchant.dto";
import { DemandeStatut } from "../generated/prisma/enums";
import { CreateKYCProfileDTO } from "../dto/create-kyc-profile.dto";
import { UploadDocumentDTO } from "../dto/upload-document.dto";
import axios from "axios";
import { config } from "../lib/config";

export class PartnerService {

    static async createPartner(dto: CreateProfilMerchantDTO) {
        return await prisma.$transaction(async (tx) => {

            // Vérifier si le client API existe
            const clientApiExists = await axios.get(`${config.authServiceUrl}/api/v1/clients/verify/${dto.clientApiId}`);

            if (!clientApiExists.data.exists) {
                throw new AppError("Client API not found", 404);
            }

            const partner = await tx.profilMerchant.findUnique({
                where: {
                    client_api_id: dto.clientApiId as string,
                },
            });

            if (partner) {
                throw new AppError("Partner already exists", 400);
            }

            const newPartner = await tx.profilMerchant.create({
                data: {
                    client_api_id: dto.clientApiId as string,
                    raison_sociale: dto.raisonSociale as string,
                    secteur_activite: dto.secteurActivite as string,
                    adresse: dto.adresseLegale as string,
                    pays: dto.pays as string,
                },
            });

            // initialiser le KYC
            await tx.kYCProfile.create({
                data: {
                    merchant_id: newPartner.id,
                    type: dto.profileType,
                }
            })

            // Créer la requête initiale
            const demande = await tx.demandeMarchande.createMany({
                data: {
                    merchant_id: newPartner.id
                }
            })

            return { newPartner, demande };
        });
    }

    // static async getPartnerById(id: string) {
    //     return await prisma.profilMerchant.findUnique({
    //         where: { id },
    //     });
    // }

}