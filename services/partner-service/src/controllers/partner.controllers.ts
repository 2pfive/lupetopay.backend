import { Request, Response } from "express";
import { PartnerService } from "../services/partner.service";
import { createApiResponse } from "../utils/apiResponse";
import { CreateProfilMerchantDTO } from "../dto/create-profil-merchant.dto";
import { CreateKYCProfileDTO } from "../dto/create-kyc-profile.dto";
import { UploadDocumentDTO } from "../dto/upload-document.dto";
import { AppError, handleApiResponseError } from "@app/shared";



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

            if (!req.user) throw new AppError('Non authentifé', 401)

            const account_id = req.user.account_id;

            const files = req.files as Express.Multer.File[];

            const requirements = JSON.parse(req.body.requirements);
            const payload = requirements.map((item: any) => {

                const attachedFiles = files
                    .filter(file =>
                        file.fieldname === item.requirement_id
                    )
                    .map(file => ({
                        originalName: file.originalname,
                        filename: file.filename,
                        path: file.path,
                        mimeType: file.mimetype,
                        size: file.size
                    }));

                return {
                    requirement_id: item.requirement_id,
                    text: item.text,
                    json: item.json,
                    documents: attachedFiles
                };

            });

            const result = await PartnerService.submitKYC(
                account_id,
                payload
            );
            res.status(201).json(createApiResponse({
                success:true,
                message:"soumission kyc effectuée avec succès",
                data:result
            }))
        } catch (error: any) {
            handleApiResponseError(error,res)
        }
    }
}