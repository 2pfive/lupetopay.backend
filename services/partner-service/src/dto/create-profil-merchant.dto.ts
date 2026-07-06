import { ProfileType } from "../generated/prisma/enums";

export interface CreateProfilMerchantDTO {
    clientApiId: string;
    raisonSociale: string;
    secteurActivite: string;
    adresseLegale: string;
    pays: string;
    profileType: ProfileType;

}

