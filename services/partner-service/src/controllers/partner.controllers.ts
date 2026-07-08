import { Request, Response } from "express";
import { PartnerService } from "../services/partner.service";
import { createApiResponse } from "../utils/apiResponse";
import { CreateProfilMerchantDTO } from "../dto/create-profil-merchant.dto";
import { CreateKYCProfileDTO } from "../dto/create-kyc-profile.dto";
import { UploadDocumentDTO } from "../dto/upload-document.dto";
import { AppError, handleApiResponseError } from "@app/shared";
import { KycSubmissionDto } from "../dto/submission-kyc.dto";
import { DocumentType } from "../generated/prisma/enums";
import { json, text } from "node:stream/consumers";


export class PartnerController {

    async createPartner(req: Request, res: Response) {
        try {
            if (!req.body) throw new AppError("invalid request's body", 400)
            if (!req.user?.account_id) throw new AppError("Non authentifié", 401)

            if (req.user.account_type !== 'client') throw new AppError("type de compte non autorisé à faire ce type de requête", 403)

            const { raisonSociale,
                secteurActivite,
                adresseLegale,
                pays,
                profileType
            } = req.body

            const result = await PartnerService.createPartner({
                raisonSociale, secteurActivite, adresseLegale, pays, profileType, clientApiId: req.user.account_id
            })

            res.status(201).json(createApiResponse({
                success: true,
                data: result,
                message: "partenaire créé avec succès"
            }))
        } catch (error: any) {
            handleApiResponseError(error, res)
        }
    }

    async reviewMerchantRequest(req: Request, res: Response) {
        try {
            if (!req.body) throw new AppError("invalid request's body", 400)
            if (!req.user?.account_id) throw new AppError("Non authentifié", 401)

            if (req.user.account_type !== 'admin') throw new AppError("type de compte non autorisé à faire ce type de requête", 403)

            const { status, comment } = req.body
            const { demande_id } = req.params
            // console.log('demande_id',demande_id)
            const result = await PartnerService.reviewMerchantRequest({
                status, demande_id: demande_id as string, comment, admin_id: req.user.account_id
            })

            res.status(200).json(createApiResponse({
                success: true,
                data: result,
                message: "review enregistrée avec succès"
            }))
        } catch (error: any) {
            console.log("erreur", error);

            handleApiResponseError(error, res)
        }
    }

    async getMerchantRequestOnboarding(req: Request, res: Response) {
        const { client_api_id } = req.params
        if (!client_api_id) throw new AppError('id client api requis', 400)
        try {
            const result = await PartnerService.getMerchantOnboarding(client_api_id as string)
            res.status(200).json(createApiResponse({
                success: true,
                message: "opération réussie",
                data: result
            }))

        } catch (error: any) {
            console.log("erreur", error);

            handleApiResponseError(error, res)
        }
    }

    async submitKYC(req: Request, res: Response) {
        try {
            // if (!req.user) throw new AppError('Non authentifié', 401);
            // const account_id = req.user.account_id;

            /**
             * 1. Structure initiale FIXE basée sur DocumentType
             */
            console.log('=== REQUÊTE REÇUE ===');
            console.log('Headers content-type:', req.headers['content-type']);
            console.log('req.body:', JSON.stringify(req.body, null, 2));
            console.log('req.files:', req.files);

            const payloadMap: Record<DocumentType, KycSubmissionDto> =
                Object.values(DocumentType).reduce((acc, type) => {
                    acc[type] = {
                        requirement_id: type,
                        text: "",
                        json: {},
                        documents: []
                    };
                    return acc;
                }, {} as Record<DocumentType, KycSubmissionDto>);

            /**
             * 2. Remplissage avec les valeurs text/json si disponibles
             */
            // ✅ AJOUTER CETTE VÉRIFICATION
            if (req.body && req.body.values) {
                try {
                    const values = typeof req.body.values === 'string'
                        ? JSON.parse(req.body.values)
                        : req.body.values;

                    for (const [type, value] of Object.entries(values)) {
                        const docType = type as DocumentType;
                        if (payloadMap[docType]) {
                            payloadMap[docType] = {
                                ...payloadMap[docType],
                                text: (value as any)?.text || payloadMap[docType].text,
                                json: (value as any)?.json || payloadMap[docType].json
                            };
                        }
                    }
                } catch (error) {
                    console.error('Erreur lors du parsing de values:', error);
                }
            }

            /**
             * 3. Remplissage avec les fichiers si disponibles
             */
            const files = (req.files as Express.Multer.File[]) ?? [];

            for (const file of files) {
                const docType = file.fieldname as DocumentType;

                if (payloadMap[docType]) {
                    payloadMap[docType].documents.push({
                        originalname: file.originalname,
                        filename: file.filename,
                        path: file.path,
                        mimetype: file.mimetype,
                        size: file.size
                    });
                } else {
                    console.warn(`Type de document non reconnu: ${file.fieldname}`);
                }
            }

            /**
             * 4. Construction du payload final
             */
            const payload = Object.entries(payloadMap).map(([documentType, item]) => ({
                document_type: documentType,
                requirement_id: item.requirement_id,
                text: item.text || "",
                json: item.json || {},
                documents: item.documents || []
            }));

            console.log('Payload envoyé:', JSON.stringify(payload, null, 2));

            res.status(201).json(createApiResponse({
                success: true,
                message: "Soumission KYC effectuée avec succès",
                data: payload
            }));

        } catch (error: any) {
            console.error('Erreur dans submitKYC:', error);
            handleApiResponseError(error, res);
        }
    }
}