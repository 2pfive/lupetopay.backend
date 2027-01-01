import { prisma } from "../src/lib/prisma.client";
import { ProfileType, DocumentType, RequirementType } from "../src/generated/prisma/enums";
import { Prisma } from "../src/generated/prisma/client";
import { DEFAULT_LIMITS } from "../src/utils/merchant-limits.util";

/**
 * Seed des politiques KYC — IDEMPOTENT.
 *
 * Chaque requirement porte un `code` unique et stable : c'est la clé de
 * soumission utilisée par le front quand le requirement n'a pas de
 * DocumentType (ex: TAX_NUMBER, UBO, PHONE_NUMBER).
 *
 * Le seed ne supprime plus rien : les dossiers KYC existants référencent les
 * policies et les soumissions référencent les requirements (clés étrangères).
 * Il met à jour en place, ce qui permet de le relancer sur une base existante.
 */

interface RequirementSeed {
    code: string;
    label: string;
    type: RequirementType;
    is_required: boolean;
    allow_documents: boolean;
    allow_text: boolean;
    allow_json: boolean;
    document_types?: DocumentType[];
    validation_config?: Prisma.InputJsonValue;
}

interface PolicySeed {
    type: ProfileType;
    name: string;
    description: string;
    requirements: RequirementSeed[];
}

const POLICIES: PolicySeed[] = [
    {
        type: ProfileType.INDIVIDUAL,
        name: "KYC Particulier",
        description: "Vérification des clients particuliers",
        requirements: [
            {
                code: "ID_CARD",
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
            {
                code: "PROOF_OF_ADDRESS",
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
            {
                code: "SELFIE",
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
            {
                code: "PHONE_NUMBER",
                label: "Numéro de téléphone vérifié",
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
    },
    {
        type: ProfileType.COMPANY,
        name: "KYC Entreprise",
        description: "Vérification des entreprises et sociétés",
        requirements: [
            {
                code: "RCCM",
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
            {
                // Pas de DocumentType : soumis par son code.
                code: "TAX_NUMBER",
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
            {
                code: "ARTICLES_OF_ASSOCIATION",
                label: "Statuts juridiques",
                type: RequirementType.DOCUMENT_ONLY,
                is_required: true,
                allow_documents: true,
                allow_text: false,
                allow_json: false,
                document_types: [DocumentType.ARTICLES_OF_ASSOCIATION]
            },
            {
                // Pas de DocumentType : soumis par son code (texte + JSON structuré).
                code: "UBO",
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
            {
                code: "HEAD_OFFICE_PROOF",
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
];

async function upsertPolicy(seed: PolicySeed) {
    const existing = await prisma.kycPolicy.findFirst({
        where: { type: seed.type, name: seed.name }
    });

    const data = { type: seed.type, name: seed.name, description: seed.description, is_active: true };

    return existing
        ? prisma.kycPolicy.update({ where: { id: existing.id }, data })
        // les limites ne sont posées qu'à la création : elles se règlent ensuite dans la console
        : prisma.kycPolicy.create({ data: { ...data, ...DEFAULT_LIMITS[seed.type] } });
}

async function upsertRequirement(policyId: string, seed: RequirementSeed) {
    const data = {
        policy_id: policyId,
        code: seed.code,
        label: seed.label,
        type: seed.type,
        is_required: seed.is_required,
        allow_documents: seed.allow_documents,
        allow_text: seed.allow_text,
        allow_json: seed.allow_json,
        document_types: seed.document_types ?? [],
        validation_config: seed.validation_config ?? Prisma.DbNull
    };

    // 1. requirement déjà codé  2. ancienne ligne sans code (même policy + libellé)
    const existing =
        await prisma.kycRequirement.findUnique({ where: { code: seed.code } }) ??
        await prisma.kycRequirement.findFirst({ where: { policy_id: policyId, label: seed.label, code: null } });

    return existing
        ? prisma.kycRequirement.update({ where: { id: existing.id }, data })
        : prisma.kycRequirement.create({ data });
}

async function main() {
    console.log("🌱 Seeding KYC system (idempotent)...");

    for (const policySeed of POLICIES) {
        const policy = await upsertPolicy(policySeed);

        for (const requirementSeed of policySeed.requirements) {
            await upsertRequirement(policy.id, requirementSeed);
        }

        console.log(`✅ ${policy.name} (${policy.type}) : ${policySeed.requirements.length} requirements — ${policy.id}`);
    }

    // Les requirements sans code restants ne sont plus soumissibles : on les signale.
    const orphans = await prisma.kycRequirement.findMany({ where: { code: null }, select: { id: true, label: true } });
    if (orphans.length) {
        console.warn("⚠️ Requirements sans code (non soumissibles) :", orphans);
    }
}

main()
    .catch((e) => {
        console.error(e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
