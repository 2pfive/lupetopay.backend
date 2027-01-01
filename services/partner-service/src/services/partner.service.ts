import { defaultLimits, grantedLimits, parseLimits, sameLimits } from "../utils/merchant-limits.util";
import { prisma } from "../lib/prisma.client";
import { AppError } from "@app/shared";
import { CreateProfilMerchantDTO } from "../dto/create-profil-merchant.dto";
import { DemandeStatut, DocumentType, RequirementSubmissionStatus, KYCStatus, KYCStep } from "../generated/prisma/enums";
import { ReviewMerchantRequestDTO } from "../dto/review-merchant-request.dto";
import axios from "axios";
import { config } from "../lib/config";
import { KycSubmissionDto } from "../dto/submission-kyc.dto";
import { computeKycProfileStatus, computeKycStep } from "../utils/kyc-status.util";
import { snapshotKycAttempt } from "../utils/kyc-attempt.util";
import { lookupDirectory } from "../utils/directory";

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
            { key: 'workspaceId', label: 'workspaceId' },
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

    static async createPartner(dto: CreateProfilMerchantDTO, userHeader?: string) {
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

        // Le workspace est l'entité qui porte réellement le dossier KYC/production
        // (une application marchande appartient à un workspace, pas à un client
        // isolé, et un workspace peut avoir plusieurs membres). Seul son
        // propriétaire peut créer ce dossier pour l'instant (décision produit).
        let workspaceResponse;

        try {
            workspaceResponse = await axios.get(
                `${config.authServiceUrl}/client/workspace/${dto.workspaceId}`,
                { headers: userHeader ? { "x-user-data": userHeader } : undefined }
            );
        } catch {
            throw new AppError("Impossible de vérifier le workspace.", 503);
        }

        const workspace = workspaceResponse.data?.data;

        if (!workspace) {
            throw new AppError("Workspace introuvable.", 404);
        }

        if (workspace.owner?.id !== dto.clientApiId) {
            throw new AppError(
                "Seul le propriétaire du workspace peut créer son profil marchand.",
                403
            );
        }

        return await prisma.$transaction(async (tx) => {

            // Vérifier si le workspace possède déjà un profil marchand
            const partner = await tx.profilMerchant.findUnique({
                where: {
                    workspace_id: dto.workspaceId as string,
                },
            });

            if (partner) {
                throw new AppError("Ce workspace possède déjà un profil marchand.", 409);
            }

            // Créer le partner
            const newPartner = await tx.profilMerchant.create({
                data: {
                    client_api_id: dto.clientApiId as string,
                    workspace_id: dto.workspaceId as string,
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

        // Première revue : accepter la demande (le KYC peut commencer) ou la rejeter.
        // VALIDEE passe obligatoirement par finalizeMerchantRequest, qui exige un KYC validé.
        if (dto.status !== DemandeStatut.EN_ATTENTE && dto.status !== DemandeStatut.REJETEE) {
            throw new AppError("status doit être EN_ATTENTE ou REJETEE", 400);
        }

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

    /**
     * Décision finale et définitive sur la demande marchande (go/no-go prod).
     * VALIDEE n'est autorisé que si le dossier KYC est déjà VALIDATED ;
     * REJETEE clôture aussi le dossier KYC pour rester cohérent.
     */
    static async finalizeMerchantRequest(dto: ReviewMerchantRequestDTO) {
        if (!dto.demande_id) throw new AppError("demande_id requis", 400)
        if (!dto.status) throw new AppError("nouveau statut de la demande requis", 400)
        if (!dto.admin_id) throw new AppError("admin_id requis", 400)

        if (dto.status !== DemandeStatut.VALIDEE && dto.status !== DemandeStatut.REJETEE) {
            throw new AppError("status doit être VALIDEE ou REJETEE", 400);
        }

        return prisma.$transaction(async (tx) => {

            const request = await tx.demandeMarchande.findUnique({
                where: {
                    id: dto.demande_id
                },
                include: {
                    kyc: { include: { policy: true } }
                }
            });

            if (!request) {
                throw new AppError("Demande introuvable.", 404);
            }

            if (request.status !== DemandeStatut.EN_ATTENTE) {
                throw new AppError(
                    "Cette demande n'est pas en attente de décision finale.",
                    409
                );
            }

            if (dto.status === DemandeStatut.VALIDEE && request.kyc.status !== KYCStatus.VALIDATED) {
                throw new AppError(
                    "Le dossier KYC doit être validé avant d'accepter définitivement cette demande.",
                    409
                );
            }

            const previousStatus = request.status;

            // la validation accorde des droits chiffrés, figés sur la demande
            const limits = dto.status === DemandeStatut.VALIDEE
                ? parseLimits(dto.limits, defaultLimits(request.kyc.type, request.kyc.policy))
                : null;

            const updatedRequest = await tx.demandeMarchande.update({
                where: {
                    id: dto.demande_id
                },
                data: {
                    status: dto.status,
                    ...(limits ?? {})
                }
            });

            //Historique de la demande

            await tx.demandeMarchandeHistory.create({
                data: {
                    demande_id: request.id,
                    admin_id: dto.admin_id,
                    ...(limits ? { details: { after: { ...limits } } } : {}),
                    action:
                        dto.status === DemandeStatut.REJETEE ? "REQUEST_REJECTED" : "KYC_COMPLETED",
                    previous_status: previousStatus,
                    new_status: dto.status,
                    comment: dto.comment
                }
            })

            // rejet définitif de la demande => clôture cohérente du dossier KYC (règle 9)
            if (dto.status === DemandeStatut.REJETEE && request.kyc.status !== KYCStatus.REJECTED) {
                await tx.kYCProfile.update({
                    where: {
                        id: request.kyc_id
                    },
                    data: {
                        status: KYCStatus.REJECTED,
                        step: KYCStep.FINAL_DECISION
                    }
                });
            }

            return updatedRequest;
        });
    }

    /**
     * Ajuste les limites d'un marchand déjà validé. Une baisse ne coupe rien : elle bloque
     * seulement les prochains ajouts (contrôlés par app-merchant-service).
     */
    static async updateDemandeLimits(dto: { demande_id: string; admin_id: string; limits: unknown; comment: unknown }) {
        const comment = typeof dto.comment === "string" ? dto.comment.trim().slice(0, 500) : "";
        if (comment.length < 3) throw new AppError("Indiquez le motif de la modification (3 caractères minimum)", 400);
        if (!dto.limits) throw new AppError("Limites requises", 400);

        return prisma.$transaction(async (tx) => {
            const demande = await tx.demandeMarchande.findUnique({
                where: { id: dto.demande_id },
                include: { kyc: { include: { policy: true } } }
            });
            if (!demande) throw new AppError("Demande introuvable.", 404);
            if (demande.status !== DemandeStatut.VALIDEE) {
                throw new AppError("Les limites se modifient une fois la demande validée.", 409);
            }

            const before = grantedLimits(demande, defaultLimits(demande.kyc.type, demande.kyc.policy));
            const after = parseLimits(dto.limits, before);
            if (sameLimits(before, after)) throw new AppError("Aucune limite n'a changé.", 400);

            const updated = await tx.demandeMarchande.update({ where: { id: demande.id }, data: after });
            await tx.demandeMarchandeHistory.create({
                data: {
                    demande_id: demande.id,
                    admin_id: dto.admin_id,
                    action: "LIMITS_UPDATED",
                    previous_status: demande.status,
                    new_status: demande.status,
                    comment,
                    details: { before: { ...before }, after: { ...after } }
                }
            });
            return updated;
        });
    }

    /** Autres dossiers du même propriétaire : chacun a ses propres limites, l'administrateur doit en voir le cumul. */
    static async listSiblingDossiers(accountId: string, merchantId: string) {
        const merchants = await prisma.profilMerchant.findMany({
            where: { client_api_id: accountId, id: { not: merchantId } },
            orderBy: { created_at: "asc" },
            include: {
                kyc_profile: {
                    include: { policy: true, demandeMarchandes: { orderBy: { created_at: "desc" }, take: 1 } }
                }
            }
        });
        return merchants.map((merchant) => {
            const kyc = merchant.kyc_profile;
            const demande = kyc?.demandeMarchandes[0];
            return {
                merchant_id: merchant.id,
                workspace_id: merchant.workspace_id,
                raison_sociale: merchant.raison_sociale,
                demande_status: demande?.status ?? null,
                limits: kyc && demande?.status === DemandeStatut.VALIDEE
                    ? grantedLimits(demande, defaultLimits(kyc.type, kyc.policy))
                    : null,
            };
        });
    }

    /**
     * File de revue des dossiers KYC (console d'administration) : un résumé
     * par dossier marchand, du plus récemment modifié au plus ancien.
     */
    static async listKycDossiers() {
        const merchants = await prisma.profilMerchant.findMany({
            orderBy: { updated_at: "desc" },
            include: {
                kyc_profile: {
                    include: {
                        policy: { include: { requirements: { select: { id: true, is_required: true } } } },
                        requirement_submissions: { select: { requirement_id: true, status: true } },
                        demandeMarchandes: {
                            orderBy: { created_at: "desc" },
                            take: 1,
                            select: { id: true, status: true, created_at: true, updated_at: true }
                        }
                    }
                }
            }
        });

        const directory = await lookupDirectory(
            [...new Set(merchants.map((m) => m.client_api_id))],
            [...new Set(merchants.map((m) => m.workspace_id).filter((id): id is string => Boolean(id)))],
        );

        return merchants.map((merchant) => {
            const kyc = merchant.kyc_profile;
            const requiredIds = new Set(
                (kyc?.policy?.requirements ?? []).filter((r) => r.is_required).map((r) => r.id)
            );
            const submissions = kyc?.requirement_submissions ?? [];
            const count = (status: RequirementSubmissionStatus) =>
                submissions.filter((s) => s.status === status).length;

            return {
                merchant_id: merchant.id,
                client_api_id: merchant.client_api_id,
                workspace_id: merchant.workspace_id,
                /** Propriétaire du dossier et workspace rattaché (annuaire de l'auth-service). */
                owner: directory.accounts[merchant.client_api_id] ?? null,
                workspace: merchant.workspace_id ? directory.workspaces[merchant.workspace_id] ?? null : null,
                raison_sociale: merchant.raison_sociale,
                secteur_activite: merchant.secteur_activite,
                pays: merchant.pays,
                created_at: merchant.created_at,
                updated_at: merchant.updated_at,
                kyc: kyc ? { id: kyc.id, type: kyc.type, status: kyc.status, step: kyc.step, updated_at: kyc.updated_at } : null,
                demande: kyc?.demandeMarchandes[0] ?? null,
                counts: {
                    required: requiredIds.size,
                    // pièces soumises en attente d'une décision admin
                    to_review: count(RequirementSubmissionStatus.SUBMITTED),
                    approved_required: submissions.filter(
                        (s) => s.status === RequirementSubmissionStatus.APPROVED && requiredIds.has(s.requirement_id)
                    ).length,
                    rejected: count(RequirementSubmissionStatus.REJECTED),
                },
            };
        });
    }

    static async getMerchantOnboarding(clientApiId: string, workspaceId?: string) {

        if (!clientApiId) {
            throw new AppError("clientApiId requis", 400);
        }

        const merchant = await prisma.profilMerchant.findFirst({

            where: {
                client_api_id: clientApiId,
                ...(workspaceId ? { workspace_id: workspaceId } : {})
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

        if (!merchant.kyc_profile) {
            throw new AppError("Dossier KYC introuvable.", 404);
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
                        // le client doit voir pourquoi un requirement est rejeté pour le corriger
                        reviewer_comment: submission.reviewer_comment,
                        reviewed_at: submission.reviewed_at,
                        text_value: submission.text_value,
                        json_value: submission.json_value,
                        documents: submission.documents
                    }))
            },
            client_api_id: undefined,
            id: undefined
        };
    }

    /**
     * Historique complet des tentatives de soumission d'un client API
     * (KYCAttempt), du plus récent au plus ancien.
     */
    static async getKycAttempts(clientApiId: string, workspaceId?: string) {
        if (!clientApiId) {
            throw new AppError("clientApiId requis", 400);
        }

        const merchant = await prisma.profilMerchant.findFirst({
            where: { client_api_id: clientApiId, ...(workspaceId ? { workspace_id: workspaceId } : {}) },
            include: {
                kyc_profile: {
                    include: {
                        attempts: {
                            orderBy: { created_at: "desc" }
                        }
                    }
                }
            }
        });

        if (!merchant) {
            throw new AppError("Profil marchand introuvable.", 404);
        }

        if (!merchant.kyc_profile) {
            throw new AppError("Dossier KYC introuvable.", 404);
        }

        return {
            account_id: merchant.client_api_id,
            kyc_id: merchant.kyc_profile.id,
            attempts: merchant.kyc_profile.attempts
        };
    }

    static async submitKYC(account_id: string, kyc_dto: KycSubmissionDto[], workspaceId?: string) {
        if (!account_id) throw new AppError('account_id requis', 400)
        if (kyc_dto.length == 0) throw new AppError('none requirement kyc provided', 400)

        return prisma.$transaction(async (tx) => {

            // récupérer le KYC
            const merchant = await tx.profilMerchant.findFirst({
                where: { client_api_id: account_id, ...(workspaceId ? { workspace_id: workspaceId } : {}) }
            });
            if (!merchant) throw new AppError("Merchant introuvable", 404);

            const kyc = await tx.kYCProfile.findUnique({
                where: {
                    merchant_id: merchant.id
                },
                include: {
                    policy: {
                        include: { requirements: true }
                    },
                    demandeMarchandes: {
                        orderBy: { created_at: "desc" },
                        take: 1
                    }
                }
            })

            if (!kyc) {
                throw new AppError("KYC introuvable", 404);
            }

            // Le client ne peut déposer ses pièces qu'une fois la demande marchande
            // acceptée par un administrateur (statut EN_ATTENTE) : tant qu'elle est encore
            // INITIEE, ou si elle a été rejetée, le dossier KYC reste fermé au dépôt.
            const latestDemande = kyc.demandeMarchandes[0];
            if (!latestDemande || latestDemande.status === DemandeStatut.INITIEE) {
                throw new AppError("Votre demande marchande doit d'abord être acceptée par un administrateur avant de pouvoir déposer vos pièces justificatives.", 403);
            }
            if (latestDemande.status === DemandeStatut.REJETEE) {
                throw new AppError("Votre demande marchande a été rejetée, le dépôt de pièces n'est plus possible.", 403);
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

                const existing = await tx.kYCRequirementSubmission.findUnique({
                    where: {
                        kyc_id_requirement_id: {
                            kyc_id: kyc.id,
                            requirement_id: requirement.id
                        }
                    },
                    include: { documents: true }
                });

                // un requirement déjà validé ne peut plus être modifié par le client
                if (existing?.status === RequirementSubmissionStatus.APPROVED) {
                    throw new AppError(
                        `${requirement.label} est déjà validé et ne peut plus être modifié.`,
                        409
                    );
                }

                const isCorrection = existing?.status === RequirementSubmissionStatus.REJECTED;

                // les nouveaux documents remplacent les anciens (règle 5)
                if (existing?.documents?.length && hasDocs) {
                    await tx.kYCDocument.deleteMany({
                        where: { submission_id: existing.id }
                    });
                }

                // upsert : resoumission d'un requirement rejeté => statut redevient
                // SUBMITTED et les commentaires du reviewer sont effacés (règle 5)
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
                        status: RequirementSubmissionStatus.SUBMITTED,
                        reviewer_comment: null,
                        reviewed_by: null,
                        reviewed_at: null
                    },
                    create: {
                        kyc_id: kyc.id,
                        requirement_id: requirement.id,
                        text_value: dto.text,
                        json_value: dto.json,
                        status: RequirementSubmissionStatus.SUBMITTED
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

                // KYCAttempt trace chaque soumission client (initiale ou correction) —
                // jamais les décisions admin (règle : historique des tentatives du client)
                await snapshotKycAttempt(tx, {
                    kyc_id: kyc.id,
                    snapshot: {
                        event: isCorrection ? "CLIENT_RESUBMIT" : "CLIENT_SUBMIT",
                        requirement_id: requirement.id,
                        submission: {
                            text_value: submission.text_value,
                            json_value: submission.json_value,
                            status: submission.status
                        },
                        documents: dto.documents ?? [],
                        previous_submission: isCorrection ? existing : null,
                        previous_documents: isCorrection ? existing.documents : null,
                        actor: { type: "client", id: account_id }
                    }
                });

                results.push(submission);
            }

            // recalcule du status global à partir de TOUTES les submissions du dossier
            // (pas seulement celles de ce batch), jamais figé en dur (règles 6/7/8)
            const allSubmissions = await tx.kYCRequirementSubmission.findMany({
                where: { kyc_id: kyc.id }
            });

            const requiredRequirements = requirements.filter(r => r.is_required);
            const newStatus = computeKycProfileStatus(kyc.status, requiredRequirements, allSubmissions);
            const newStep = computeKycStep(newStatus);

            const updatedProfile = await tx.kYCProfile.update({
                where: { id: kyc.id },
                data: {
                    step: newStep,
                    status: newStatus
                }
            });

            return {
                kyc: updatedProfile,
                submissions: results
            }
        })
    }

    /** Workspaces dont le propriétaire a fait valider son KYC et sa demande : « vérifiés » dans la console. */
    static async listVerifiedWorkspaceIds(): Promise<string[]> {
        const rows = await prisma.profilMerchant.findMany({
            where: { workspace_id: { not: null }, kyc_profile: { status: KYCStatus.VALIDATED } },
            select: {
                workspace_id: true,
                kyc_profile: { select: { demandeMarchandes: { orderBy: { created_at: "desc" }, take: 1, select: { status: true } } } },
            },
        });
        return rows
            .filter((row) => row.kyc_profile?.demandeMarchandes[0]?.status === DemandeStatut.VALIDEE)
            .map((row) => row.workspace_id as string);
    }

    static async verifyEligibility(account_id: string, workspaceId?: string) {

        if (!account_id)
            throw new AppError("account_id requis", 400);

        const merchant = await prisma.profilMerchant.findFirst({
            where: { client_api_id: account_id, ...(workspaceId ? { workspace_id: workspaceId } : {}) }
        });

        return this.computeEligibility(merchant);
    }

    /**
     * Équivalent workspace de verifyEligibility. C'est la version destinée à être
     * appelée par app-merchant-service avant un passage en production : une
     * application appartient à un workspace, pas à un client isolé.
     */
    static async verifyEligibilityByWorkspace(workspace_id: string) {

        if (!workspace_id)
            throw new AppError("workspace_id requis", 400);

        const merchant = await prisma.profilMerchant.findUnique({
            where: { workspace_id }
        });

        return this.computeEligibility(merchant);
    }

    private static async computeEligibility(merchant: { id: string } | null) {
        if (!merchant)
            throw new AppError("Profil marchand introuvable", 404);

        const kyc = await prisma.kYCProfile.findUnique({
            where: {
                merchant_id: merchant.id
            },
            include: {
                policy: true,
                demandeMarchandes: { orderBy: { created_at: "desc" }, take: 1 }
            }
        });

        if (!kyc)
            throw new AppError("KYC introuvable", 404);

        const demande = kyc.demandeMarchandes[0];

        if (!demande)
            throw new AppError("Demande marchande introuvable", 404);

        const eligible =
            kyc.status === "VALIDATED" &&
            demande.status === "VALIDEE";

        return {
            eligible,
            kyc_status: kyc.status,
            demande_status: demande.status,
            limits: eligible ? grantedLimits(demande, defaultLimits(kyc.type, kyc.policy)) : null
        };
    }
}