import { prisma } from "../lib/prisma.client";
import { AppError } from "@app/shared";
import { CreateProfilMerchantDTO } from "../dto/create-profil-merchant.dto";
import { DemandeStatut, DocumentType } from "../generated/prisma/enums";
import { ReviewMerchantRequestDTO } from "../dto/review-merchant-request.dto";
import axios from "axios";
import { config } from "../lib/config";
import { KycSubmissionDto } from "../dto/submission-kyc.dto";

// Classe de validation
class CreateProfilMerchantValidator {
    private errors: string[] = [];

    constructor(private dto: CreateProfilMerchantDTO) { }

    validate(): string[] {
        this.validateRequiredFields();
        // this.validateEmail();
        // this.validatePhone();
        this.validateCountry();
        return this.errors;
    }

    private validateRequiredFields() {
        const requiredFields = [
            { key: 'clientApiId', label: 'clientApiId' },
            { key: 'raisonSociale', label: 'Raison sociale' },
            { key: 'secteurActivite', label: "Secteur d'activité" },
            { key: 'adresseLegale', label: 'Adresse légale' },
            { key: 'pays', label: 'Pays' },
            { key: 'profileType', label: 'Type de profil' }
        ];

        requiredFields.forEach(({ key, label }) => {
            const value = this.dto[key as keyof CreateProfilMerchantDTO];
            if (!value || (typeof value === 'string' && value.trim() === '')) {
                this.errors.push(`${label} est requis`);
            }
        });
    }

    // private validateEmail() {
    //     if (this.dto.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this.dto.email)) {
    //         this.errors.push("Format d'email invalide");
    //     }
    // }

    // private validatePhone() {
    //     if (this.dto.telephone && !/^[0-9+\-\s()]{8,20}$/.test(this.dto.telephone)) {
    //         this.errors.push("Format de téléphone invalide (8-20 caractères, chiffres, +, -, espaces, parenthèses)");
    //     }
    // }

    private validateCountry() {
        // Liste des codes pays valides
        const validCountries = ['CG', 'BE', 'CH', 'CA', 'SN', 'CI', 'CM', 'MA', 'TN', 'DZ'];
        if (this.dto.pays && !validCountries.includes(this.dto.pays.toUpperCase())) {
            this.errors.push(`Pays invalide. Valeurs autorisées: ${validCountries.join(', ')}`);
        }
    }
}

export class PartnerService {

    static async createPartner(dto: CreateProfilMerchantDTO) {
        // Validation avec la classe
        const validator = new CreateProfilMerchantValidator(dto);
        const validationErrors = validator.validate();

        if (validationErrors.length > 0) {
            throw new AppError(`Validation échouée: ${validationErrors.join(", ")}`, 400);
        }

        let clientApiExists;

        try {
            clientApiExists = await axios.get(
                `${config.authServiceUrl}/client/verify/${dto.clientApiId}`
            );
        } catch {
            throw new AppError(
                "Impossible de vérifier le client API.",
                503
            );
        }


        if (!clientApiExists.data.data.exists) {
            throw new AppError(
                "Client API introuvable.",
                404
            );
        }
        return await prisma.$transaction(async (tx) => {

            // Vérifier si le partner existe déjà
            const partner = await tx.profilMerchant.findUnique({
                where: {
                    client_api_id: dto.clientApiId as string,
                },
            });

            if (partner) {
                throw new AppError("Ce client possède déjà un profil marchand.", 409);
            }

            // Créer le partner
            const newPartner = await tx.profilMerchant.create({
                data: {
                    client_api_id: dto.clientApiId as string,
                    raison_sociale: dto.raisonSociale as string,
                    secteur_activite: dto.secteurActivite as string,
                    adresse: dto.adresseLegale as string,
                    pays: dto.pays as string,
                },
            });

            const policy = await tx.kycPolicy.findFirst({
                where: {
                    type: dto.profileType,
                    is_active: true,
                },
            });

            if (!policy) {
                throw new AppError(
                    "Aucune politique KYC active pour ce type de profil.",
                    500
                );
            }

            // initialiser le KYC
            const kyc = await tx.kYCProfile.create({
                data: {
                    merchant_id: newPartner.id,
                    type: dto.profileType,
                    policy_id: policy.id,
                },
            });

            // Créer la requête initiale
            const demande = await tx.demandeMarchande.create({
                data: {
                    kyc_id: kyc.id,
                    status: DemandeStatut.INITIEE,
                }
            });

            return {
                partner: newPartner,
                kyc_profile: kyc,
                merchant_request: demande,
            };
        });
    }

    static async reviewMerchantRequest(dto: ReviewMerchantRequestDTO) {
        if (!dto.demande_id) throw new AppError("demande_id requis", 400)
        if (!dto.status) throw new AppError("nouveaux statut de la demande requis", 400)
        if (!dto.admin_id) throw new AppError("admin_id requis", 400)

        return prisma.$transaction(async (tx) => {

            const request = await tx.demandeMarchande.findUnique({
                where: {
                    id: dto.demande_id
                },
                include: {
                    kyc: true
                }
            });

            if (!request) {
                throw new AppError("Demande introuvable.", 404);
            }

            if (request.status !== DemandeStatut.INITIEE) {
                throw new AppError(
                    "Cette demande a déjà été traitée.",
                    409
                );
            }

            const previousStatus = request.status
            const updatedRequest = await tx.demandeMarchande.update({
                where: {
                    id: dto.demande_id
                },
                data: {
                    status: dto.status,
                }
            });

            //Historique de la demande

            await tx.demandeMarchandeHistory.create({
                data: {
                    demande_id: request.id,
                    admin_id: dto.admin_id,
                    action:
                        dto.status === DemandeStatut.REJETEE ? "REQUEST_REJECTED" : "REQUEST_APPROVED",
                    previous_status: previousStatus,
                    new_status: dto.status,
                    comment: dto.comment
                }
            })

            // Si la demande est acceptée,
            // le client peut commencer son KYC.
            if (dto.status === DemandeStatut.EN_ATTENTE) {

                await tx.kYCProfile.update({
                    where: {
                        id: request.kyc_id
                    },
                    data: {
                        step: "DOCUMENT_COLLECTION",
                    }
                });


                // TODO :
                // Publier un évènement ou notifier le client
                // "Votre demande a été acceptée, veuillez compléter votre dossier KYC."
            }
            return updatedRequest;
        });
    }

    static async getMerchantOnboarding(clientApiId: string) {

        if (!clientApiId) {
            throw new AppError("clientApiId requis", 400);
        }

        const merchant = await prisma.profilMerchant.findUnique({

            where: {
                client_api_id: clientApiId
            },

            include: {

                kyc_profile: {

                    include: {

                        policy: {

                            include: {
                                requirements: {
                                    orderBy: {
                                        created_at: "asc"
                                    }
                                }
                            }
                        },

                        requirement_submissions: {
                            include: {
                                requirement: true,
                                documents: {
                                    orderBy: {
                                        created_at: "desc"
                                    },
                                }
                            }
                        },

                        demandeMarchandes: {

                            include: {
                                histories: {
                                    orderBy: {
                                        created_at: "desc"
                                    }
                                }
                            },

                            orderBy: {
                                created_at: "desc"
                            },

                            take: 1
                        }
                    }
                }
            }
        });

        if (!merchant) {
            throw new AppError("Profil marchand introuvable.", 404);
        }

        return {
            account_id: merchant.client_api_id,
            merchant_id: merchant.id,
            ...merchant,
            kyc_profile: {
                ...merchant.kyc_profile,
                requirement_submissions:
                    merchant.kyc_profile.requirement_submissions.map(submission => ({
                        id: submission.id,
                        requirement_id: submission.requirement_id,
                        label: submission.requirement.label,
                        status: submission.status,
                        text_value: submission.text_value,
                        json_value: submission.json_value,
                        documents: submission.documents
                    }))
            },
            client_api_id: undefined,
            id: undefined
        };
    }

    static async submitKYC(account_id: string, kyc_dto: KycSubmissionDto[]) {
        if (!account_id) throw new AppError('account_id requis', 400)
        if (kyc_dto.length == 0) throw new AppError('none requirement kyc provided', 400)

        return prisma.$transaction(async (tx) => {

            // récupérer le KYC
            const merchant = await tx.profilMerchant.findUnique({
                where: { client_api_id: account_id }
            });
            if (!merchant) throw new AppError("Merchant introuvable", 404);

            const kyc = await tx.kYCProfile.findUnique({
                where: {
                    merchant_id: merchant.id
                },
                include: {
                    policy: {
                        include: { requirements: true }
                    }
                }
            })

            if (!kyc) {
                throw new AppError("KYC introuvable", 404);
            }

            const requirements = kyc.policy?.requirements || []

            const results = [];

            // traitement des soumissions
            for (const dto of kyc_dto) {
                const requirement = requirements.find(r =>
                    r.document_types.includes(dto.requirement_id as DocumentType) ||
                    r.code === dto.requirement_id
                )

                if (!requirement) {
                    throw new AppError(`Requirement invalide: ${dto.requirement_id}`, 400);
                }

                // validation du type de contenu
                const hasText = !!dto.text
                const hasJson = !!dto.json && Object.keys(dto.json).length > 0
                const hasDocs = !!dto.documents?.length;

                if (!hasText && !hasJson && !hasDocs) {
                    throw new AppError(
                        `Submission vide pour requirement ${requirement.label}`,
                        400
                    );
                }

                // Vérification des règles du requirement
                if (hasText && !requirement.allow_text) throw new AppError(`${requirement.label} n'accepte pas de texte`, 400)
                if (hasJson && !requirement.allow_json) throw new AppError(`${requirement.label} n'accepte pas de JSON`, 400)
                if (hasDocs && !requirement.allow_documents) throw new AppError(`${requirement.label} n'accepte pas de pièces jointes`, 400)

                // upsert 
                const submission = await tx.kYCRequirementSubmission.upsert({
                    where: {
                        kyc_id_requirement_id: {
                            kyc_id: kyc.id,
                            requirement_id: requirement.id
                        }
                    },
                    update: {
                        text_value: dto.text,
                        json_value: dto.json,
                        status: "SUBMITTED"
                    },
                    create: {
                        kyc_id: kyc.id,
                        requirement_id: requirement.id,
                        text_value: dto.text,
                        json_value: dto.json,
                        status: "SUBMITTED"

                    }
                })

                if (dto.documents?.length) {
                    await Promise.all(
                        dto.documents.map(doc =>
                            tx.kYCDocument.create({
                                data: {
                                    submission_id: submission.id,
                                    data: doc
                                }
                            })
                        )
                    );
                }

                results.push(submission);
            }

            await tx.kYCProfile.update({
                where: { id: kyc.id },
                data: {
                    step: "DOCUMENT_VERIFICATION",
                    status: "IN_REVIEW"
                }
            });

            return {
                kyc,
                submissions: results
            }
        })
    }
}