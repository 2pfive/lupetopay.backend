import { Request, Response } from "express";
import { PartnerService } from "../services/partner.service";
import { createApiResponse } from "../utils/apiResponse";
import { CreateProfilMerchantDTO } from "../dto/create-profil-merchant.dto";
import { CreateKYCProfileDTO } from "../dto/create-kyc-profile.dto";
import { UploadDocumentDTO } from "../dto/upload-document.dto";


export const createPartnerController = async (
    req: Request,
    res: Response
) => {

    try {

        // extraction explicite des champs
        const {
            clientApiId,
            raisonSociale,
            secteurActivite,
            adresseLegale,
            pays
        } = req.body;

        // DTO
        const dto: CreateProfilMerchantDTO = {
            clientApiId,
            raisonSociale,
            secteurActivite,
            adresseLegale,
            pays
        };

        // appel service
        const partner = await PartnerService.createPartner(dto);

        return res.status(201).json(
            createApiResponse({
                success: true,
                message: "Profil marchand créé avec succès",
                data: partner
            })
        );

    } catch (error: any) {

        console.error(error);

        return res.status(500).json(
            createApiResponse({
                success: false,
                message: error.message || "Internal server error"
            })
        );
    }
};

export const getPartnerByIdController = async (
    req: Request,
    res: Response
) => {

    try {

        const id = req.params.id as string;

        const partner = await PartnerService.getPartnerById(id);

        if (!partner) {

            return res.status(404).json(
                createApiResponse({
                    success: false,
                    message: "Profil marchand introuvable"
                })
            );
        }

        return res.status(200).json(
            createApiResponse({
                success: true,
                message: "Profil marchand trouvé",
                data: partner
            })
        );

    } catch (error: any) {

        console.error(error);

        return res.status(500).json(
            createApiResponse({
                success: false,
                message: error.message || "Internal server error"
            })
        );
    }
};

export const checkPartnerExistsController = async (
    req: Request,
    res: Response
) => {

    try {

        const id = req.params.id as string;

        const exists = await PartnerService.partnerExists(id);

        return res.status(200).json(
            createApiResponse({
                success: true,
                message: "Vérification effectuée",
                data: {
                    exists
                }
            })
        );

    } catch (error: any) {

        console.error(error);

        return res.status(500).json(
            createApiResponse({
                success: false,
                message: error.message || "Internal server error"
            })
        );
    }
};

export const getAllPartnersController = async (
    req: Request,
    res: Response
) => {

    try {

        const page = Number(req.query.page) || 1;
        const limit = Number(req.query.limit) || 10;

        const partners = await PartnerService.getAllPartners(
            page,
            limit
        );

        return res.status(200).json(
            createApiResponse({
                success: true,
                message: "Profils marchands récupérés avec succès",
                data: partners
            })
        );

    } catch (error: any) {

        console.error(error);

        return res.status(500).json(
            createApiResponse({
                success: false,
                message: error.message || "Internal server error"
            })
        );
    }
};

export const updatePartnerStatusController = async (
    req: Request,
    res: Response
) => {

    try {

        const id = req.params.id as string;

        const { statutCompte } = req.body;

        const partner = await PartnerService.updatePartnerStatus(
            id,
            statutCompte
        );

        return res.status(200).json(
            createApiResponse({
                success: true,
                message: "Statut du profil marchand mis à jour",
                data: partner
            })
        );

    } catch (error: any) {

        console.error(error);

        return res.status(500).json(
            createApiResponse({
                success: false,
                message: error.message || "Internal server error"
            })
        );
    }
};

export const updateDemandeStatutController = async (
    req: Request,
    res: Response
) => {

    try {

        const { statut } = req.body;

        console.log("ID DEMANDE =", req.params.id);
        console.log("STATUT =", statut);

        const demande =
            await PartnerService.updateDemandeStatut(
                req.params.id as string,
                statut
            );

        return res.status(200).json({

            success: true,
            data: demande,
            message: "Statut mis à jour"
        });

    } catch (error: any) {

        console.error(error);

        return res.status(500).json({

            success: false,
            message: error.message,
            error
        });
    }
};

export const getAllDemandesController = async (
    _req: Request,
    res: Response
) => {

    try {

        const demandes =
            await PartnerService.getAllDemandes();

        return res.status(200).json({

            success: true,
            data: demandes
        });

    } catch (error) {

        return res.status(500).json({

            success: false,
            message: "Erreur serveur"
        });
    }
};

export const createKYCProfileController = async (
    req: Request,
    res: Response
) => {

    try {

        const {
            merchantId,
            profileType,
            adresseLegale,
            pays
        } = req.body;

        const dto: CreateKYCProfileDTO = {
            merchantId,
            profileType,
            adresseLegale,
            pays
        };

        const profile =
            await PartnerService.createKYCProfile(dto);

        return res.status(201).json({

            success: true,
            data: profile,
            message: "Profil KYC créé"
        });

    } catch (error: any) {

        return res.status(500).json({

            success: false,
            message: error.message
        });
    }
};

export const getKYCProfileController = async (
    req: Request,
    res: Response
) => {

    try {

        const merchantId = req.params.merchantId as string;

        const profile =
            await PartnerService.getKYCProfile(
                merchantId
            );

        return res.status(200).json({

            success: true,
            data: profile
        });

    } catch (error: any) {

        return res.status(500).json({

            success: false,
            message: error.message
        });
    }
};

export const uploadDocumentController = async (
    req: Request,
    res: Response
) => {

    try {

        const {
            kycProfileId,
            typeDocument,
            numeroDocument
        } = req.body;

        const file = req.file;

        if (!file) {
            throw new Error("Document requis");
        }

        const document =
            await PartnerService.uploadDocument({

                kycProfileId,
                typeDocument,
                numeroDocument,
                urlDocument: file.path,
                format: file.mimetype,
                taille: file.size
            });

        return res.status(201).json({

            success: true,
            data: document,
            message: "Document uploadé avec succès"
        });

    } catch (error: any) {

        return res.status(500).json({

            success: false,
            message: error.message
        });
    }
};