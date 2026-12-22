import { DocumentType } from "../generated/prisma/enums";

export interface UploadDocumentDTO {
    kycProfileId: string;
    typeDocument: DocumentType;
    numeroDocument: string;
    urlDocument: string;
    format: string;
    taille: number;
}