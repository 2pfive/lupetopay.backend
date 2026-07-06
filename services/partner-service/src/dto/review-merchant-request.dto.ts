import { DemandeStatut } from "../generated/prisma/enums";

export interface ReviewMerchantRequestDTO {
    demande_id: string;
    status: DemandeStatut;
    admin_id:string;
    comment?: string;
}