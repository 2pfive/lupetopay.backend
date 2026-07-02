import { ProfileType } from "@prisma/client";

export interface CreateKYCProfileDTO {
    merchantId: string;
    profileType: ProfileType;
    adresseLegale: string;
    pays: string;
}