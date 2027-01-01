import { DemandeStatut } from "../generated/prisma/enums";

export interface ReviewMerchantRequestDTO {
    demande_id: string;
    status: DemandeStatut;
    admin_id:string;
    comment?: string;
    /** Limites accordées à la validation ; à défaut, celles du profil KYC. */
    limits?: unknown;
}