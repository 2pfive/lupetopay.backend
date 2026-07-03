import { ProfileType } from "../generated/prisma/enums";

export interface CreateKYCProfileDTO {
    merchantId: string;
    profileType: ProfileType;
    adresseLegale: string;
    pays: string;
}