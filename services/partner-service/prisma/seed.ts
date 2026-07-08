import { prisma } from "../src/lib/prisma.client";
import { ProfileType, DocumentType, RequirementType } from "../src/generated/prisma/enums";

async function main() {
    console.log("🌱 Seeding KYC system (HYBRID MODEL)...");

    // ======================================================
    // CLEAN DEV
    // ======================================================
    await prisma.kycRequirement.deleteMany();
    await prisma.kycPolicy.deleteMany();

    // ======================================================
    // INDIVIDUAL POLICY
    // ======================================================
    const individualPolicy = await prisma.kycPolicy.create({
        data: {
            type: ProfileType.INDIVIDUAL,
            name: "KYC Particulier",
            description: "Vérification des clients particuliers",
            is_active: true,

            requirements: {
                create: [
                    // 1. DOCUMENT ONLY
                    {
                        label: "Pièce d'identité nationale",
                        type: RequirementType.HYBRID,
                        is_required: true,
                        allow_documents: true,
                        allow_text: false,
                        allow_json: true,
                        document_types: [DocumentType.ID_CARD],
                        validation_config: {
                            minAge: 18,
                            requiredFields: ["number", "name", "dob"]
                        }
                    },

                    // 2. HYBRID (document + metadata)
                    {
                        label: "Justificatif de domicile",
                        type: RequirementType.HYBRID,
                        is_required: true,
                        allow_documents: true,
                        allow_text: true,
                        allow_json: true,
                        document_types: [DocumentType.PROOF_OF_ADDRESS],
                        validation_config: {
                            maxAgeDays: 90,
                            acceptedFormats: ["pdf", "jpg", "png"]
                        }
                    },

                    // 3. DOCUMENT ONLY
                    {
                        label: "Selfie de vérification biométrique",
                        type: RequirementType.DOCUMENT_ONLY,
                        is_required: true,
                        allow_documents: true,
                        allow_text: false,
                        allow_json: false,
                        document_types: [DocumentType.SELFIE],
                        validation_config: {
                            faceMatch: true
                        }
                    },

                    // 4. TEXT ONLY (exemple nouveau modèle)
                    {
                        label: "Numéro de téléphone vérifié",
                        code: "PHONE_NUMBER",
                        type: RequirementType.TEXT_ONLY,
                        is_required: true,
                        allow_documents: false,
                        allow_text: true,
                        allow_json: false,
                        validation_config: {
                            regex: "^\\+?[0-9]{8,15}$"
                        }
                    }
                ]
            }
        }
    });

    // ======================================================
    // COMPANY POLICY
    // ======================================================
    const companyPolicy = await prisma.kycPolicy.create({
        data: {
            type: ProfileType.COMPANY,
            name: "KYC Entreprise",
            description: "Vérification des entreprises et sociétés",
            is_active: true,

            requirements: {
                create: [
                    // 1. DOCUMENT ONLY
                    {
                        label: "Registre de commerce (RCCM)",
                        type: RequirementType.DOCUMENT_ONLY,
                        is_required: true,
                        allow_documents: true,
                        allow_text: false,
                        allow_json: false,
                        document_types: [DocumentType.RCCM],
                        validation_config: {
                            mustBeActive: true
                        }
                    },

                    // 2. HYBRID
                    {
                        label: "Numéro fiscal entreprise",
                        type: RequirementType.HYBRID,
                        is_required: true,
                        allow_documents: false,
                        allow_text: true,
                        allow_json: true,
                        validation_config: {
                            format: "alphanumeric",
                            minLength: 8
                        }
                    },

                    // 3. DOCUMENT ONLY
                    {
                        label: "Statuts juridiques",
                        type: RequirementType.DOCUMENT_ONLY,
                        is_required: true,
                        allow_documents: true,
                        allow_text: false,
                        allow_json: false,
                        document_types: [DocumentType.ARTICLES_OF_ASSOCIATION]
                    },

                    // 4. HYBRID (UBO = texte + json structuré)
                    {
                        label: "Bénéficiaires effectifs (UBO)",
                        type: RequirementType.HYBRID,
                        is_required: true,
                        allow_documents: false,
                        allow_text: true,
                        allow_json: true,
                        validation_config: {
                            minUBO: 1,
                            requiredJsonSchema: {
                                fields: ["name", "percentage", "nationality"]
                            }
                        }
                    },

                    // 5. DOCUMENT ONLY
                    {
                        label: "Justificatif de siège social",
                        type: RequirementType.DOCUMENT_ONLY,
                        is_required: true,
                        allow_documents: true,
                        allow_text: false,
                        allow_json: false,
                        document_types: [DocumentType.PROOF_OF_ADDRESS],
                        validation_config: {
                            maxAgeDays: 90
                        }
                    }
                ]
            }
        }
    });

    console.log("✅ Seed KYC terminé (modèle hybride)");
    console.log("INDIVIDUAL POLICY:", individualPolicy.id);
    console.log("COMPANY POLICY:", companyPolicy.id);
}

main()
    .catch((e) => {
        console.error(e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });