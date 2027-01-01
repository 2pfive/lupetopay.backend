import { Request, Response } from "express";
import { PartnerService } from "../services/partner.service";
import { KycReviewService } from "../services/kyc-review.service";
import { listKycQueue } from "../services/kyc-queue.service";
import { notifyKyc } from "../utils/notify";
import { lookupDirectory } from "../utils/directory";
import { createApiResponse } from "../utils/apiResponse";
import { CreateProfilMerchantDTO } from "../dto/create-profil-merchant.dto";
import { CreateKYCProfileDTO } from "../dto/create-kyc-profile.dto";
import { UploadDocumentDTO } from "../dto/upload-document.dto";
import { AppError, assertAdminPermission, handleApiResponseError } from "@app/shared";
import { KycSubmissionDto } from "../dto/submission-kyc.dto";
import { DocumentType } from "../generated/prisma/enums";
import { json, text } from "node:stream/consumers";


/**
 * Workspace auquel se limite un appel. Un compte marchand n'agit que sur son workspace actif
 * (celui de son jeton) ; l'administrateur peut préciser ?workspace_id=.
 */
function scopeOf(req: Request): string | undefined {
    if (req.user?.account_type === "client") {
        if (!req.user.workspace_id) throw new AppError("Aucun workspace actif", 403);
        return req.user.workspace_id;
    }
    return typeof req.query.workspace_id === "string" ? req.query.workspace_id : undefined;
}

const plural = (count: number, one: string, many: string) => `${count} ${count > 1 ? many : one}`;

/** Limites accordées, en clair, pour les notifications au marchand. */
function describeLimits(demande: { max_production_apps: number | null; max_whitelist_ips: number | null }) {
    return `${plural(demande.max_production_apps ?? 0, "application", "applications")}, avec ${plural(demande.max_whitelist_ips ?? 0, "entrée", "entrées")} de whitelist au maximum par application`;
}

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
                profileType,
                workspace_id
            } = req.body

            const userHeader = req.headers["x-user-data"];

            const result = await PartnerService.createPartner({
                raisonSociale, secteurActivite, adresseLegale, pays, profileType,
                clientApiId: req.user.account_id,
                workspaceId: workspace_id
            }, typeof userHeader === "string" ? userHeader : undefined)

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

            assertAdminPermission(req.user, "kyc:review");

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

    async finalizeMerchantRequest(req: Request, res: Response) {
        try {
            if (!req.body) throw new AppError("invalid request's body", 400)
            if (!req.user?.account_id) throw new AppError("Non authentifié", 401)

            assertAdminPermission(req.user, "kyc:review");

            const { status, comment, limits } = req.body
            const { demande_id } = req.params

            const result = await PartnerService.finalizeMerchantRequest({
                status, demande_id: demande_id as string, comment, limits, admin_id: req.user.account_id
            })

            const approved = result.status === "VALIDEE";
            void notifyKyc(
                result.kyc_id,
                approved ? "Demande marchande validée" : "Demande marchande rejetée",
                approved
                    ? `Votre demande marchande est validée. Vous pouvez avoir en production : ${describeLimits(result)}.`
                    : `Votre demande marchande a été rejetée.${comment ? ` Motif : ${comment}` : ""}`,
            );

            res.status(200).json(createApiResponse({
                success: true,
                data: result,
                message: "décision finale enregistrée avec succès"
            }))
        } catch (error: any) {
            handleApiResponseError(error, res)
        }
    }

    async updateDemandeLimits(req: Request, res: Response) {
        try {
            if (!req.user?.account_id) throw new AppError("Non authentifié", 401)
            assertAdminPermission(req.user, "kyc:review");

            const result = await PartnerService.updateDemandeLimits({
                demande_id: String(req.params.demande_id),
                admin_id: req.user.account_id,
                limits: req.body?.limits,
                comment: req.body?.comment,
            })

            void notifyKyc(
                result.kyc_id,
                "Vos limites de production ont changé",
                `Vous pouvez désormais avoir en production : ${describeLimits(result)}. Motif : ${String(req.body.comment).trim()}`,
            );

            res.status(200).json(createApiResponse({ success: true, data: result, message: "limites mises à jour" }))
        } catch (error: any) {
            handleApiResponseError(error, res)
        }
    }

    async getMerchantRequestOnboarding(req: Request, res: Response) {
        const { client_api_id } = req.params
        if (!client_api_id) throw new AppError('id client api requis', 400)
        try {
            if (req.user?.account_type === "admin") assertAdminPermission(req.user, "kyc:read")
            const onboarding = await PartnerService.getMerchantOnboarding(client_api_id as string, scopeOf(req))
            // la console affiche le propriétaire et le workspace du dossier
            let result: any = onboarding
            if (req.user?.account_type === "admin") {
                const directory = await lookupDirectory([onboarding.account_id], onboarding.workspace_id ? [onboarding.workspace_id] : [])
                result = {
                    ...onboarding,
                    owner: directory.accounts[onboarding.account_id] ?? null,
                    workspace: onboarding.workspace_id ? directory.workspaces[onboarding.workspace_id] ?? null : null,
                    other_dossiers: await PartnerService.listSiblingDossiers(onboarding.account_id, onboarding.merchant_id),
                }
            }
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

    async listKycDossiers(req: Request, res: Response) {
        try {
            if (!req.user?.account_id) throw new AppError("Non authentifié", 401);
            assertAdminPermission(req.user, "kyc:read");

            const result = await listKycQueue(req.query as Record<string, unknown>)

            res.status(200).json(createApiResponse({
                success: true,
                message: "dossiers KYC récupérés",
                data: result
            }))
        } catch (error: any) {
            handleApiResponseError(error, res)
        }
    }

    async getKycAttempts(req: Request, res: Response) {
        try {
            if (!req.user?.account_id) throw new AppError("Non authentifié", 401);
            assertAdminPermission(req.user, "kyc:read");

            const { client_api_id } = req.params;
            if (!client_api_id) throw new AppError('id client api requis', 400)

            const result = await PartnerService.getKycAttempts(client_api_id as string, scopeOf(req))

            res.status(200).json(createApiResponse({
                success: true,
                message: "opération réussie",
                data: result
            }))
        } catch (error: any) {
            handleApiResponseError(error, res)
        }
    }

    async submitKYC(req: Request, res: Response) {
        try {
            const { account_id } = req.params;
            if (!account_id) throw new AppError("account_id requis", 400);
            // seul le propriétaire du dossier dépose les pièces, dans son workspace actif
            if (req.user?.account_type !== "client" || req.user.account_id !== account_id) {
                throw new AppError("Vous n'êtes pas autorisé à effectuer cette opération", 403);
            }

            /**
             * 1. Structure initiale FIXE basée sur DocumentType,
             * complétée par les codes de requirements sans document_types
             * (ex: requirements TEXT_ONLY comme le numéro de téléphone)
             */
            // Doit rester aligné avec les codes des requirements sans DocumentType
            // du seed (prisma/seed.ts) et SUBMITTABLE_CUSTOM_CODES côté front.
            const CUSTOM_REQUIREMENT_CODES = ["PHONE_NUMBER", "TAX_NUMBER", "UBO"] as const;

            const payloadMap: Record<string, KycSubmissionDto> =
                [...Object.values(DocumentType), ...CUSTOM_REQUIREMENT_CODES].reduce((acc, key) => {
                    acc[key] = {
                        requirement_id: key,
                        text: "",
                        json: {},
                        documents: []
                    };
                    return acc;
                }, {} as Record<string, KycSubmissionDto>);

            console.log("payload map", payloadMap);

            /**
             * 2. Remplissage avec les valeurs text/json si disponibles
             */
            // AJOUTER CETTE VÉRIFICATION
            if (req.body && req.body.values) {
                try {
                    const values = typeof req.body.values === 'string'
                        ? JSON.parse(req.body.values)
                        : req.body.values;
                    console.log("values 👀👀👀👀👀", values);

                    for (const [type, value] of Object.entries(values)) {
                        const docType = type;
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
                const docType = file.fieldname;
                const entry = payloadMap[docType];

                if (entry) {
                    entry.documents?.push({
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
            const payload = Object.entries(payloadMap)
                .map(([documentType, item]) => ({
                    document_type: documentType,
                    requirement_id: item.requirement_id,
                    text: item.text || "",
                    json: item.json || {},
                    documents: item.documents || []
                }))
                // ne soumettre que les exigences réellement renseignées
                // (texte, json ou documents), sinon la validation de policy
                // rejette les types non applicables au profil du marchand
                .filter(item =>
                    item.text ||
                    Object.keys(item.json).length > 0 ||
                    item.documents.length > 0
                );

            console.log("payload", payload);

            const result = await PartnerService.submitKYC(account_id as string, payload, scopeOf(req));
            void notifyKyc(result.kyc.id, "Dossier KYC soumis", "Des pièces ont été envoyées pour vérification.");

            res.status(201).json(createApiResponse({
                success: true,
                message: "Soumission KYC effectuée avec succès",
                data: result
            }));

        } catch (error: any) {
            // console.error('Erreur dans submitKYC:', error);
            handleApiResponseError(error, res);
        }
    }

    async reviewRequirementSubmission(req: Request, res: Response) {
        try {
            if (!req.user?.account_id) throw new AppError("Non authentifié", 401);
            assertAdminPermission(req.user, "kyc:review");

            const { kyc_id, requirement_id } = req.params;
            const { decision, reviewer_comment } = req.body;

            const result = await KycReviewService.reviewRequirementSubmission({
                kyc_id: kyc_id as string,
                requirement_id: requirement_id as string,
                decision,
                reviewer_comment,
                admin_id: req.user.account_id
            });

            void notifyKyc(
                kyc_id as string,
                "Une pièce de votre dossier KYC a été examinée",
                `Consultez votre dossier pour voir le résultat.${reviewer_comment ? ` Commentaire : ${reviewer_comment}` : ""}`,
            );

            res.status(200).json(createApiResponse({
                success: true,
                data: result,
                message: "review du requirement enregistrée avec succès"
            }));
        } catch (error: any) {
            handleApiResponseError(error, res);
        }
    }

    async closeKycProfile(req: Request, res: Response) {
        try {
            if (!req.user?.account_id) throw new AppError("Non authentifié", 401);
            assertAdminPermission(req.user, "kyc:review");

            const { kyc_id } = req.params;
            const { reason } = req.body;

            const result = await KycReviewService.closeKycProfileDefinitively({
                kyc_id: kyc_id as string,
                reason,
                admin_id: req.user.account_id
            });

            void notifyKyc(kyc_id as string, "Dossier KYC clôturé", `Votre dossier a été clôturé. Motif : ${reason}`);

            res.status(200).json(createApiResponse({
                success: true,
                data: result,
                message: "dossier KYC clôturé définitivement"
            }));
        } catch (error: any) {
            handleApiResponseError(error, res);
        }
    }

    async verifyEligibility(req: Request, res: Response) {
        try {
            const { account_id } = req.params
            if (!account_id) throw new AppError("account_id requis", 400)

            const result = await PartnerService.verifyEligibility(account_id as string, scopeOf(req))
            res.status(200).json(createApiResponse({
                success: true,
                data: result,
                message: "statut d'éligilibité récupéré avec succès"
            }))
        } catch (error: any) {
            handleApiResponseError(error, res);
        }
    }

    // Destiné à être appelé par app-merchant-service avant un passage en
    // production : une application appartient à un workspace, pas à un client.
    async verifyEligibilityByWorkspace(req: Request, res: Response) {
        try {
            const { workspace_id } = req.params
            if (!workspace_id) throw new AppError("workspace_id requis", 400)

            const result = await PartnerService.verifyEligibilityByWorkspace(workspace_id as string)
            res.status(200).json(createApiResponse({
                success: true,
                data: result,
                message: "statut d'éligilibité récupéré avec succès"
            }))
        } catch (error: any) {
            handleApiResponseError(error, res);
        }
    }
}