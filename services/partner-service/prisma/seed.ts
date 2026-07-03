import { prisma } from "../src/lib/prisma.client";
import { ProfileType } from "../src/generated/prisma/enums";
import { DocumentType } from "../src/generated/prisma/enums";

async function main() {
    console.log("🌱 Seeding KYC system...");

    // ======================================================
    // 1. CLEAN (OPTIONNEL EN DEV)
    // ======================================================
    await prisma.kycRequirement.deleteMany();
    await prisma.kycPolicy.deleteMany();

    // ======================================================
    // 2. INDIVIDUAL TEMPLATE
    // ======================================================
    const individualTemplate = await prisma.kycPolicy.create({
        data: {
            type: ProfileType.INDIVIDUAL as ProfileType,
            name: "KYC Individual",
            description: "KYC for individual clients",
            requirements: {
                create: [
                    {
                        document_type: DocumentType.ID_CARD as DocumentType,
                        required: true,
                        label: "National ID Card",
                        validation_config: {
                            minAge: 18,
                            requiredFields: ["number", "name", "dob"],
                        },
                    },
                    {
                        document_type: DocumentType.PROOF_OF_ADDRESS as DocumentType,
                        required: true,
                        label: "Proof of Address",
                        validation_config: {
                            maxAgeDays: 90,
                        },
                    },
                    {
                        document_type: DocumentType.SELFIE as DocumentType,
                        required: true,
                        label: "Selfie for face verification",
                        validation_config: {
                            faceMatch: true,
                        },
                    },
                ],
            },
        },
    });

    // ======================================================
    // 3. COMPANY TEMPLATE
    // ======================================================
    const companyTemplate = await prisma.kycPolicy.create({
        data: {
            type: ProfileType.COMPANY as ProfileType,
            name: "KYC Company",
            description: "KYC for corporate/business clients",

            requirements: {
                create: [
                    {
                        document_type: DocumentType.RCCM as DocumentType,
                        required: true,
                        label: "Company Registration (RCCM)",
                        validation_config: {
                            mustBeActive: true,
                        },
                    },
                    {
                        document_type: DocumentType.TAX_ID as DocumentType,
                        required: true,
                        label: "Tax Identification Number",
                        validation_config: {},
                    },
                    {
                        document_type: DocumentType.ARTICLES_OF_ASSOCIATION as DocumentType,
                        required: true,
                        label: "Articles of Association",
                        validation_config: {},
                    },
                    {
                        document_type: DocumentType.UBO_DECLARATION as DocumentType,
                        required: true,
                        label: "Ultimate Beneficial Owners Declaration",
                        validation_config: {
                            minUBO: 1,
                        },
                    },
                    {
                        document_type: DocumentType.PROOF_OF_ADDRESS as DocumentType,
                        required: true,
                        label: "Company Proof of Address",
                        validation_config: {
                            maxAgeDays: 90,
                        },
                    },
                ],
            },
        },
    });

    console.log("✅ KYC Templates created:");
    console.log(" - INDIVIDUAL:", individualTemplate.id);
    console.log(" - COMPANY:", companyTemplate.id);
}

main()
    .catch((e) => {
        console.error(e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });