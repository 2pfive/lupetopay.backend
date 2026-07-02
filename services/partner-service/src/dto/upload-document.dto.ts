import { DocumentType } from "@prisma/client";

export interface UploadDocumentDTO {
    kycProfileId: string;
    typeDocument: DocumentType;
    numeroDocument: string;
    urlDocument: string;
    format: string;
    taille: number;
}