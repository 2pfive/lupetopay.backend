import { KYCStatus, KYCStep, RequirementSubmissionStatus } from "../generated/prisma/enums";

type RequirementLike = { id: string };
type SubmissionLike = { requirement_id: string; status: RequirementSubmissionStatus };

/**
 * Dérive le status global du KYCProfile à partir de l'état de ses
 * requirements obligatoires. `REJECTED` est un état terminal explicite
 * (clôture admin) et n'est jamais recalculé ici.
 */
export function computeKycProfileStatus(
    currentStatus: KYCStatus,
    requiredRequirements: RequirementLike[],
    submissions: SubmissionLike[]
): KYCStatus {
    if (currentStatus === KYCStatus.REJECTED) return KYCStatus.REJECTED;

    const statusByRequirementId = new Map(
        submissions.map(s => [s.requirement_id, s.status])
    );

    const requiredStatuses = requiredRequirements.map(r => statusByRequirementId.get(r.id));

    if (requiredStatuses.some(status => status === RequirementSubmissionStatus.REJECTED)) {
        return KYCStatus.ACTION_REQUIRED;
    }

    if (
        requiredStatuses.length > 0 &&
        requiredStatuses.every(status => status === RequirementSubmissionStatus.APPROVED)
    ) {
        return KYCStatus.VALIDATED;
    }

    if (requiredStatuses.some(status => status === RequirementSubmissionStatus.SUBMITTED)) {
        return KYCStatus.IN_REVIEW;
    }

    return KYCStatus.PENDING;
}

export function computeKycStep(status: KYCStatus): KYCStep {
    switch (status) {
        case KYCStatus.PENDING:
        case KYCStatus.ACTION_REQUIRED:
            return KYCStep.DOCUMENT_COLLECTION;
        case KYCStatus.IN_REVIEW:
            return KYCStep.DOCUMENT_VERIFICATION;
        case KYCStatus.VALIDATED:
        case KYCStatus.REJECTED:
            return KYCStep.FINAL_DECISION;
    }
}
