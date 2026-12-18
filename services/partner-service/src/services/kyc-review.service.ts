import { prisma } from "../lib/prisma.client";
import { AppError } from "@app/shared";
import { KYCStatus, RequirementSubmissionStatus, DemandeStatut, KYCStep } from "../generated/prisma/enums";
import { ReviewRequirementSubmissionDTO } from "../dto/review-requirement-submission.dto";
import { CloseKycProfileDTO } from "../dto/close-kyc-profile.dto";
import { computeKycProfileStatus, computeKycStep } from "../utils/kyc-status.util";

export class KycReviewService {

    /**
     * Décision admin sur UN requirement. Recalcule le status global du
     * KYCProfile à partir de l'ensemble des requirements obligatoires
     * (voir kyc-status.util.ts) — jamais REJECTED via cette voie (règle 6/9).
     */
    static async reviewRequirementSubmission(dto: ReviewRequirementSubmissionDTO) {
        if (!dto.kyc_id) throw new AppError("kyc_id requis", 400);
        if (!dto.requirement_id) throw new AppError("requirement_id requis", 400);
        if (!dto.admin_id) throw new AppError("admin_id requis", 400);
        if (
            dto.decision !== RequirementSubmissionStatus.APPROVED &&
            dto.decision !== RequirementSubmissionStatus.REJECTED
        ) {
            throw new AppError("decision doit être APPROVED ou REJECTED", 400);
        }

        return prisma.$transaction(async (tx) => {
            const kyc = await tx.kYCProfile.findUnique({
                where: { id: dto.kyc_id },
                include: {
                    policy: { include: { requirements: true } },
                    requirement_submissions: true
                }
            });

            if (!kyc) throw new AppError("Dossier KYC introuvable.", 404);

            if (kyc.status === KYCStatus.REJECTED) {
                throw new AppError("Ce dossier KYC est définitivement clôturé.", 409);
            }

            const submission = kyc.requirement_submissions.find(
                s => s.requirement_id === dto.requirement_id
            );

            if (!submission) {
                throw new AppError("Aucune soumission trouvée pour ce requirement.", 404);
            }

            if (submission.status !== RequirementSubmissionStatus.SUBMITTED) {
                throw new AppError(
                    `Cette soumission n'est pas en attente de revue (statut actuel: ${submission.status}).`,
                    409
                );
            }

            const updatedSubmission = await tx.kYCRequirementSubmission.update({
                where: { id: submission.id },
                data: {
                    status: dto.decision,
                    reviewer_comment: dto.reviewer_comment ?? null,
                    reviewed_by: dto.admin_id,
                    reviewed_at: new Date()
                }
            });

            const remainingSubmissions = kyc.requirement_submissions.map(s =>
                s.id === updatedSubmission.id ? updatedSubmission : s
            );

            const requiredRequirements = (kyc.policy?.requirements ?? []).filter(r => r.is_required);

            const newStatus = computeKycProfileStatus(kyc.status, requiredRequirements, remainingSubmissions);
            const newStep = computeKycStep(newStatus);

            let updatedProfile: typeof kyc = kyc;
            if (newStatus !== kyc.status || newStep !== kyc.step) {
                updatedProfile = await tx.kYCProfile.update({
                    where: { id: kyc.id },
                    data: { status: newStatus, step: newStep },
                    include: {
                        policy: { include: { requirements: true } },
                        requirement_submissions: true
                    }
                });
            }

            return { submission: updatedSubmission, profile: updatedProfile };
        });
    }

    /**
     * Seule voie vers KYCStatus.REJECTED (règle 9) : clôture définitive
     * décidée explicitement par un admin (fraude, refus définitif, abandon...).
     */
    static async closeKycProfileDefinitively(dto: CloseKycProfileDTO) {
        if (!dto.kyc_id) throw new AppError("kyc_id requis", 400);
        if (!dto.admin_id) throw new AppError("admin_id requis", 400);
        if (!dto.reason) throw new AppError("reason requis", 400);

        return prisma.$transaction(async (tx) => {
            const kyc = await tx.kYCProfile.findUnique({
                where: { id: dto.kyc_id },
                include: {
                    demandeMarchandes: {
                        orderBy: { created_at: "desc" },
                        take: 1
                    }
                }
            });

            if (!kyc) throw new AppError("Dossier KYC introuvable.", 404);

            if (kyc.status === KYCStatus.REJECTED) {
                throw new AppError("Ce dossier est déjà clôturé.", 409);
            }

            const latestDemandeBeforeUpdate = kyc.demandeMarchandes[0];
            if (kyc.status === KYCStatus.VALIDATED && latestDemandeBeforeUpdate?.status === DemandeStatut.VALIDEE) {
                throw new AppError("Ce dossier est déjà validé, il ne peut plus être clôturé.", 409);
            }

            const updatedProfile = await tx.kYCProfile.update({
                where: { id: kyc.id },
                data: { status: KYCStatus.REJECTED, step: KYCStep.FINAL_DECISION }
            });

            const latestDemande = kyc.demandeMarchandes[0];
            if (latestDemande && latestDemande.status !== DemandeStatut.REJETEE) {
                const previousDemandeStatus = latestDemande.status;

                await tx.demandeMarchande.update({
                    where: { id: latestDemande.id },
                    data: { status: DemandeStatut.REJETEE }
                });

                await tx.demandeMarchandeHistory.create({
                    data: {
                        demande_id: latestDemande.id,
                        admin_id: dto.admin_id,
                        action: "REQUEST_REJECTED",
                        previous_status: previousDemandeStatus,
                        new_status: DemandeStatut.REJETEE,
                        comment: dto.reason
                    }
                });
            }

            return updatedProfile;
        });
    }
}
