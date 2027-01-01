import axios from "axios";
import { AppError, parseWhitelistEntry } from "@app/shared";
import { config } from "./config/config";
import { environment_type, status_app } from "./generated/prisma/enums";
import { Prisma } from "./generated/prisma/client";

/** Droits accordés par le partner-service à la validation de la demande marchande. */
export interface MerchantLimits {
    max_production_apps: number;
    max_whitelist_ips: number;
    /** Plus grande plage autorisée, en préfixe IPv4 (32 = adresses uniques seulement). */
    min_cidr_prefix: number;
}

interface Eligibility {
    eligible: boolean;
    limits: MerchantLimits | null;
}

/** Éligibilité et limites du workspace ; null s'il n'a pas de dossier marchand. */
export async function fetchEligibility(workspaceId: string): Promise<Eligibility | null> {
    let data: any;
    try {
        const response = await axios.get(`${config.partner_service_url}/workspace/${workspaceId}/verify/status`, { timeout: 10_000 });
        data = response.data?.data;
    } catch (error: any) {
        if (error.response?.status === 404) return null;
        throw new AppError("Impossible de vérifier l'éligibilité du workspace auprès du Partner Service.", 503);
    }

    if (!data?.eligible) return { eligible: false, limits: null };
    // échec fermé : sans limites lisibles, rien de nouveau n'est autorisé
    const limits = data.limits as MerchantLimits | undefined;
    if (!limits || ![limits.max_production_apps, limits.max_whitelist_ips, limits.min_cidr_prefix].every(Number.isInteger)) {
        throw new AppError("Les limites du workspace sont illisibles, réessayez plus tard.", 503);
    }
    return { eligible: true, limits };
}

/** Limites du workspace, ou erreur si la production ne lui est pas ouverte. */
export async function requireLimits(workspaceId: string): Promise<MerchantLimits> {
    const eligibility = await fetchEligibility(workspaceId);
    if (!eligibility) throw new AppError("Aucun dossier KYC pour ce workspace : production non autorisée.", 409);
    if (!eligibility.limits) {
        throw new AppError("Le workspace n'est pas encore éligible pour la production (KYC ou demande marchande non validés).", 409);
    }
    return eligibility.limits;
}

/** Applications qui occupent une place : en production, actives ou suspendues. Une application supprimée libère la sienne. */
export function countProductionApps(client: Pick<Prisma.TransactionClient, "merchantApplications">, workspaceId: string) {
    return client.merchantApplications.count({
        where: {
            workspace_id: workspaceId,
            environment: environment_type.PRODUCTION,
            OR: [{ status: null }, { status: { not: status_app.DISABLED } }],
        },
    });
}

/** Sérialise les opérations soumises aux limites d'un même workspace (deux validations simultanées, par exemple). */
export async function lockWorkspace(tx: Prisma.TransactionClient, workspaceId: string) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"merchant-limits:" + workspaceId}))`;
}

export function assertProductionSlot(used: number, limits: MerchantLimits) {
    if (used < limits.max_production_apps) return;
    throw new AppError(
        `Limite atteinte : ${used} application(s) en production sur ${limits.max_production_apps} autorisée(s). `
        + "Repassez une application en sandbox, supprimez-en une ou contactez LupétoPay pour relever la limite.",
        409, "PRODUCTION_APPS_LIMIT");
}

/** Une plage IPv6 est admise si elle ne compte pas plus d'adresses que la plage IPv4 autorisée. */
function isRangeAllowed(entry: string, minPrefix: number) {
    const { family, prefix } = parseWhitelistEntry(entry);
    if (prefix === undefined) return true;
    return family === "ipv4" ? prefix >= minPrefix : 128 - prefix <= 32 - minPrefix;
}

export function assertRangesAllowed(entries: string[], limits: MerchantLimits) {
    const refused = entries.filter((entry) => !isRangeAllowed(entry, limits.min_cidr_prefix));
    if (!refused.length) return;
    const size = 2 ** (32 - limits.min_cidr_prefix);
    throw new AppError(
        `Plage d'adresses non autorisée en production (${refused.join(", ")}) : `
        + (size === 1 ? "saisissez des adresses IP uniques." : `${size} adresses au maximum par plage (/${limits.min_cidr_prefix} en IPv4).`),
        409, "WHITELIST_RANGE_LIMIT");
}

/** `count` : nombre d'entrées une fois l'opération faite. */
export function assertWhitelistCount(count: number, limits: MerchantLimits) {
    if (count <= limits.max_whitelist_ips) return;
    throw new AppError(
        `Limite de ${limits.max_whitelist_ips} adresse(s) par application en production dépassée : retirez-en ou contactez LupétoPay.`,
        409, "WHITELIST_LIMIT");
}
