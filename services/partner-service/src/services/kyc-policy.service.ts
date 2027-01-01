import { AppError } from "@app/shared";
import { prisma } from "../lib/prisma.client";
import { DEFAULT_LIMITS, parseLimits, pickLimits, type MerchantLimits } from "../utils/merchant-limits.util";
import { DocumentType, ProfileType, RequirementType } from "../generated/prisma/enums";

const PROFILE_TYPES = Object.values(ProfileType) as string[];
const REQUIREMENT_TYPES = Object.values(RequirementType) as string[];
const DOCUMENT_TYPES = Object.values(DocumentType) as string[];

/**
 * Configuration des profils KYC (politiques par type : particulier / entreprise) et de
 * leurs pièces exigées (requirements). Une seule politique active par type : c'est elle
 * qu'utilise la création d'un nouveau dossier KYC.
 */
export class KycPolicyService {

    static async list() {
        const policies = await prisma.kycPolicy.findMany({
            orderBy: [{ type: "asc" }, { created_at: "asc" }],
            include: {
                requirements: {
                    orderBy: { created_at: "asc" },
                    include: { _count: { select: { submissions: true } } },
                },
                _count: { select: { kyc_profiles: true } },
            },
        });
        return policies.map(({ _count, requirements, ...policy }) => ({
            ...policy,
            profiles_count: _count.kyc_profiles,
            requirements: requirements.map(({ _count: c, ...r }) => ({ ...r, submissions_count: c.submissions })),
        }));
    }

    static async createPolicy(input: Record<string, unknown>) {
        const type = String(input.type ?? "");
        if (!PROFILE_TYPES.includes(type)) throw new AppError("Type de profil invalide (INDIVIDUAL ou COMPANY)", 400);
        const name = this.text(input.name, "Nom", 3, 80);
        return prisma.kycPolicy.create({
            data: { type: type as ProfileType, name, description: this.optionalText(input.description, 300), is_active: false,
                ...parseLimits(input.limits, DEFAULT_LIMITS[type as ProfileType]),
            },
        });
    }

    /** Activer une politique désactive les autres politiques du même type (une seule en vigueur). */
    static async updatePolicy(id: string, input: Record<string, unknown>) {
        const policy = await prisma.kycPolicy.findUnique({ where: { id }, include: { _count: { select: { requirements: true } } } });
        if (!policy) throw new AppError("Profil KYC introuvable", 404);

        const data: { name?: string; description?: string | null; is_active?: boolean } & Partial<MerchantLimits> = {};
        if (input.limits !== undefined) Object.assign(data, parseLimits(input.limits, pickLimits(policy)));
        if (input.name !== undefined) data.name = this.text(input.name, "Nom", 3, 80);
        if (input.description !== undefined) data.description = this.optionalText(input.description, 300);
        if (input.is_active !== undefined) {
            if (typeof input.is_active !== "boolean") throw new AppError("is_active doit être un booléen", 400);
            if (input.is_active && policy._count.requirements === 0) throw new AppError("Ajoutez au moins une pièce avant d'activer ce profil", 409);
            if (!input.is_active && policy.is_active) {
                throw new AppError("Activez un autre profil de ce type : il doit toujours y en avoir un en vigueur", 409);
            }
            data.is_active = input.is_active;
        }

        return prisma.$transaction(async (tx) => {
            if (data.is_active) {
                await tx.kycPolicy.updateMany({ where: { type: policy.type, id: { not: id } }, data: { is_active: false } });
            }
            return tx.kycPolicy.update({ where: { id }, data });
        });
    }

    /** Un profil système, en vigueur ou déjà utilisé par des dossiers ne peut pas être supprimé. */
    static async deletePolicy(id: string) {
        const policy = await prisma.kycPolicy.findUnique({ where: { id }, include: { _count: { select: { kyc_profiles: true } } } });
        if (!policy) throw new AppError("Profil KYC introuvable", 404);
        if (policy.is_system) throw new AppError("Profil système : il ne peut pas être supprimé", 409);
        if (policy.is_active) throw new AppError("Ce profil est en vigueur : mettez-en un autre en vigueur avant de le supprimer", 409);
        if (policy._count.kyc_profiles > 0) throw new AppError("Des dossiers ont été créés avec ce profil : il ne peut plus être supprimé", 409);

        await prisma.$transaction([
            prisma.kycRequirement.deleteMany({ where: { policy_id: id } }),
            prisma.kycPolicy.delete({ where: { id } }),
        ]);
        return { id };
    }

    static async addRequirement(policyId: string, input: Record<string, unknown>) {
        const policy = await prisma.kycPolicy.findUnique({ where: { id: policyId } });
        if (!policy) throw new AppError("Profil KYC introuvable", 404);
        return prisma.kycRequirement.create({ data: { policy_id: policyId, ...(await this.requirementData(input, true)) } as any });
    }

    static async updateRequirement(id: string, input: Record<string, unknown>) {
        const existing = await prisma.kycRequirement.findUnique({ where: { id } });
        if (!existing) throw new AppError("Pièce introuvable", 404);
        if (existing.is_system) throw new AppError("Pièce système : elle ne peut être ni modifiée ni supprimée", 409);
        return prisma.kycRequirement.update({ where: { id }, data: await this.requirementData(input, false, existing.id) });
    }

    /** Une pièce déjà soumise par des marchands ne peut pas être supprimée (historique des dossiers). */
    static async deleteRequirement(id: string) {
        const existing = await prisma.kycRequirement.findUnique({ where: { id }, include: { _count: { select: { submissions: true } } } });
        if (!existing) throw new AppError("Pièce introuvable", 404);
        if (existing.is_system) throw new AppError("Pièce système : elle ne peut être ni modifiée ni supprimée", 409);
        if (existing._count.submissions > 0) {
            throw new AppError("Cette pièce a déjà été soumise par des marchands : rendez-la facultative au lieu de la supprimer", 409);
        }
        await prisma.kycRequirement.delete({ where: { id } });
        return { id };
    }

    // ----- validation -----

    private static text(value: unknown, field: string, min: number, max: number) {
        const v = typeof value === "string" ? value.trim() : "";
        if (v.length < min || v.length > max) throw new AppError(`${field} : ${min} à ${max} caractères`, 400);
        return v;
    }

    private static optionalText(value: unknown, max: number) {
        if (value === null || value === undefined) return null;
        const v = String(value).trim();
        if (v.length > max) throw new AppError(`Description : ${max} caractères maximum`, 400);
        return v || null;
    }

    /** Les autorisations (documents / texte) découlent du type : pas d'incohérence possible. */
    private static async requirementData(input: Record<string, unknown>, creating: boolean, currentId?: string) {
        const data: Record<string, unknown> = {};

        if (creating || input.label !== undefined) data.label = this.text(input.label, "Libellé", 3, 120);

        if (creating || input.code !== undefined) {
            const code = String(input.code ?? "").trim().toUpperCase();
            if (!/^[A-Z][A-Z0-9_]{2,39}$/.test(code)) throw new AppError("Code invalide : 3 à 40 caractères, majuscules, chiffres et _", 400);
            const clash = await prisma.kycRequirement.findFirst({ where: { code, ...(currentId ? { id: { not: currentId } } : {}) } });
            if (clash) throw new AppError("Ce code est déjà utilisé par une autre pièce", 409);
            data.code = code;
        }

        if (creating || input.type !== undefined) {
            const type = String(input.type ?? "");
            if (!REQUIREMENT_TYPES.includes(type)) throw new AppError("Type invalide (DOCUMENT_ONLY, TEXT_ONLY ou HYBRID)", 400);
            data.type = type;
            data.allow_documents = type !== "TEXT_ONLY";
            data.allow_text = type !== "DOCUMENT_ONLY";
            data.allow_json = false;
        }

        if (creating || input.document_types !== undefined) {
            const list = Array.isArray(input.document_types) ? input.document_types.map(String) : [];
            const invalid = list.filter((d) => !DOCUMENT_TYPES.includes(d));
            if (invalid.length) throw new AppError(`Types de document inconnus : ${invalid.join(", ")}`, 400);
            data.document_types = [...new Set(list)];
        }
        if ((data.type ?? input.type) === "TEXT_ONLY") data.document_types = [];
        if ((data.type === "DOCUMENT_ONLY" || data.type === "HYBRID") && Array.isArray(data.document_types) && !(data.document_types as string[]).length) {
            throw new AppError("Choisissez au moins un type de document accepté", 400);
        }

        if (creating || input.is_required !== undefined) {
            data.is_required = input.is_required === undefined ? true : Boolean(input.is_required);
        }
        return data;
    }
}
