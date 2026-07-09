import { RequirementSubmissionStatus } from "../generated/prisma/enums";

export interface ReviewRequirementSubmissionDTO {
    kyc_id: string;
    requirement_id: string;
    decision: RequirementSubmissionStatus;
    admin_id: string;
    reviewer_comment?: string;
}
