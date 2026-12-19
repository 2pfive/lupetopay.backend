import { ProfileType } from "../generated/prisma/enums";

export interface CreateProfilMerchantDTO {
    clientApiId: string;
    workspaceId: string;
    raisonSociale: string;
    secteurActivite: string;
    adresseLegale: string;
    pays: string;
    profileType: ProfileType;

}

