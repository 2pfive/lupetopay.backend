import { AppError } from "@app/shared";
import { ProfileType } from "../generated/prisma/enums";

/** Droits chiffrés d'un marchand en production. */
export interface MerchantLimits {
    /** Applications en production, actives ou suspendues, par workspace. */
    max_production_apps: number;
    /** Entrées de la whitelist par application en production. */
    max_whitelist_ips: number;
    /** Plus grande plage autorisée, en préfixe IPv4 : 32 = adresses uniques seulement, 28 = 16 adresses. */
    min_cidr_prefix: number;
}

type StoredLimits = { [K in keyof MerchantLimits]: number | null };

export const DEFAULT_LIMITS: Record<ProfileType, MerchantLimits> = {
    INDIVIDUAL: { max_production_apps: 1, max_whitelist_ips: 3, min_cidr_prefix: 32 },
    COMPANY: { max_production_apps: 5, max_whitelist_ips: 10, min_cidr_prefix: 28 },
};

const RULES: Record<keyof MerchantLimits, { label: string; min: number; max: number }> = {
    max_production_apps: { label: "Applications en production", min: 1, max: 50 },
    max_whitelist_ips: { label: "Entrées de la whitelist", min: 1, max: 50 },
    min_cidr_prefix: { label: "Plus grande plage d'IP (préfixe)", min: 24, max: 32 },
};
const KEYS = Object.keys(RULES) as (keyof MerchantLimits)[];

/** Contrôle une saisie ; un champ absent garde la valeur de `base`. */
export function parseLimits(input: unknown, base: MerchantLimits): MerchantLimits {
    if (input === undefined || input === null) return base;
    if (typeof input !== "object" || Array.isArray(input)) throw new AppError("Limites invalides", 400);

    const result = { ...base };
    for (const key of KEYS) {
        const value = (input as Record<string, unknown>)[key];
        if (value === undefined) continue;
        const { label, min, max } = RULES[key];
        if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max) {
            throw new AppError(`${label} : nombre entier entre ${min} et ${max}`, 400);
        }
        result[key] = value;
    }
    return result;
}

export function pickLimits(source: MerchantLimits): MerchantLimits {
    return {
        max_production_apps: source.max_production_apps,
        max_whitelist_ips: source.max_whitelist_ips,
        min_cidr_prefix: source.min_cidr_prefix,
    };
}

/** Limites par défaut d'un dossier : celles de son profil KYC, sinon celles de son type. */
export function defaultLimits(type: ProfileType, policy: MerchantLimits | null | undefined): MerchantLimits {
    return policy ? pickLimits(policy) : DEFAULT_LIMITS[type];
}

/** Limites accordées à la demande, complétées par celles du dossier si elles manquent. */
export function grantedLimits(demande: StoredLimits, fallback: MerchantLimits): MerchantLimits {
    return {
        max_production_apps: demande.max_production_apps ?? fallback.max_production_apps,
        max_whitelist_ips: demande.max_whitelist_ips ?? fallback.max_whitelist_ips,
        min_cidr_prefix: demande.min_cidr_prefix ?? fallback.min_cidr_prefix,
    };
}

export const sameLimits = (a: MerchantLimits, b: MerchantLimits) => KEYS.every((key) => a[key] === b[key]);
