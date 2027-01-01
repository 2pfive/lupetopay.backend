import { AppError } from "@app/shared";
import { prisma } from "../lib/prisma.client";
import { Prisma } from "../generated/prisma/client";
import { KYCStatus, ProfileType, RequirementSubmissionStatus } from "../generated/prisma/enums";
import { lookupDirectory, searchDirectory } from "../utils/directory";

const CATEGORIES = ["todo", "merchant", "validated", "closed"] as const;
const MAX_PAGE_SIZE = 100;

/**
 * Un dossier par ligne, avec ce qui sert à le classer : dernière demande et pièces soumises ou rejetées.
 * Mêmes règles que l'« action attendue » affichée par la console (utils/kycQueue.ts) :
 * - closed : KYC ou demande rejetés ; validated : demande validée ;
 * - todo : une décision de l'administrateur est attendue ; merchant : c'est au marchand d'agir.
 */
const DOSSIERS = Prisma.sql`
    WITH demande AS (
        SELECT DISTINCT ON (kyc_id) kyc_id, status::text AS status
        FROM "DemandeMarchande" ORDER BY kyc_id, created_at DESC
    ), pieces AS (
        SELECT kyc_id,
               COUNT(*) FILTER (WHERE status = 'SUBMITTED') AS to_review,
               COUNT(*) FILTER (WHERE status = 'REJECTED') AS rejected
        FROM "KYCRequirementSubmission" GROUP BY kyc_id
    ), base AS (
        SELECT m.id, m.client_api_id, m.workspace_id, m.raison_sociale, m.secteur_activite, m.pays,
               COALESCE(k.updated_at, m.updated_at) AS updated_at,
               COALESCE(k.type::text, '') AS type, COALESCE(k.status::text, '') AS kyc_status,
               COALESCE(d.status, '') AS demande_status,
               COALESCE(p.to_review, 0) AS to_review, COALESCE(p.rejected, 0) AS rejected
        FROM "ProfilMerchant" m
        LEFT JOIN "KYCProfile" k ON k.merchant_id = m.id
        LEFT JOIN demande d ON d.kyc_id = k.id
        LEFT JOIN pieces p ON p.kyc_id = k.id
    ), dossiers AS (
        SELECT *,
               CASE
                   WHEN kyc_status = 'REJECTED' OR demande_status = 'REJETEE' THEN 'closed'
                   WHEN demande_status = 'VALIDEE' THEN 'validated'
                   WHEN demande_status = 'INITIEE' OR to_review > 0
                        OR (demande_status = 'EN_ATTENTE' AND kyc_status = 'VALIDATED') THEN 'todo'
                   ELSE 'merchant'
               END AS category,
               (kyc_status NOT IN ('REJECTED', 'VALIDATED') AND demande_status NOT IN ('REJETEE', 'VALIDEE')
                   AND (kyc_status = 'ACTION_REQUIRED' OR rejected > 0)) AS needs_info
        FROM base
    )`;

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

function oneOf(value: unknown, allowed: readonly string[], label: string) {
    const input = text(value);
    if (input && !allowed.includes(input)) throw new AppError(`${label} invalide`, 400, "VALIDATION_ERROR");
    return input;
}

/** Instant ISO ; les colonnes sont des timestamps sans fuseau, en UTC. */
function instant(value: unknown, label: string) {
    const input = text(value);
    if (!input) return null;
    const date = new Date(input);
    if (Number.isNaN(date.getTime())) throw new AppError(`${label} : date invalide`, 400, "VALIDATION_ERROR");
    return Prisma.sql`(${date.toISOString()}::timestamptz AT TIME ZONE 'UTC')`;
}

async function buildConditions(query: Record<string, unknown>) {
    const conditions: Prisma.Sql[] = [];
    const category = oneOf(query.category, CATEGORIES, "category");
    const kycStatus = oneOf(query.kyc_status, Object.values(KYCStatus), "kyc_status");
    const type = oneOf(query.type, Object.values(ProfileType), "type");
    const from = instant(query.from, "from");
    const before = instant(query.before, "before");

    if (category) conditions.push(Prisma.sql`category = ${category}`);
    if (kycStatus) conditions.push(Prisma.sql`kyc_status = ${kycStatus}`);
    if (type) conditions.push(Prisma.sql`type = ${type}`);
    if (query.needs_info === "true") conditions.push(Prisma.sql`needs_info`);
    if (from) conditions.push(Prisma.sql`updated_at >= ${from}`);
    if (before) conditions.push(Prisma.sql`updated_at < ${before}`);

    const q = text(query.q).slice(0, 100);
    if (q) {
        // la console affiche les pays en toutes lettres : elle transmet les codes correspondant à la recherche
        const countries = text(query.countries).toUpperCase().split(",").filter((code) => /^[A-Z]{2}$/.test(code));
        // propriétaires et workspaces sont connus de l'auth-service seulement
        const { account_ids, workspace_ids } = await searchDirectory(q);
        const local = q.toLowerCase().split(/\s+/).map((word) =>
            Prisma.sql`strpos(lower(concat_ws(' ', raison_sociale, secteur_activite, pays)), ${word}) > 0`);
        conditions.push(Prisma.sql`((${Prisma.join(local, " AND ")})
            OR upper(pays) = ANY(${countries}::text[])
            OR client_api_id = ANY(${account_ids}::text[])
            OR workspace_id = ANY(${workspace_ids}::text[]))`);
    }
    return conditions.length ? Prisma.sql`WHERE ${Prisma.join(conditions, " AND ")}` : Prisma.empty;
}

/**
 * File de revue des dossiers KYC (console d'administration) : une page de résumés filtrés,
 * et les compteurs de toute la file.
 */
export async function listKycQueue(query: Record<string, unknown>) {
    const page = Math.max(1, Math.floor(Number(query.page)) || 1);
    const page_size = Math.min(MAX_PAGE_SIZE, Math.max(1, Math.floor(Number(query.page_size)) || 15));
    const where = await buildConditions(query);
    const order = query.sort === "oldest" ? Prisma.sql`ASC` : Prisma.sql`DESC`;

    const [rows, matches, groups] = await Promise.all([
        prisma.$queryRaw<{ id: string }[]>`${DOSSIERS}
            SELECT id FROM dossiers ${where}
            ORDER BY updated_at ${order}, id LIMIT ${page_size} OFFSET ${(page - 1) * page_size}`,
        prisma.$queryRaw<{ total: number }[]>`${DOSSIERS} SELECT COUNT(*)::int AS total FROM dossiers ${where}`,
        prisma.$queryRaw<{ category: (typeof CATEGORIES)[number]; total: number; needs_info: number }[]>`${DOSSIERS}
            SELECT category, COUNT(*)::int AS total, COUNT(*) FILTER (WHERE needs_info)::int AS needs_info
            FROM dossiers GROUP BY category`,
    ]);

    const counts = { todo: 0, merchant: 0, validated: 0, closed: 0, all: 0, needs_info: 0 };
    for (const group of groups) {
        counts[group.category] = group.total;
        counts.all += group.total;
        counts.needs_info += group.needs_info;
    }
    return { items: await summaries(rows.map((row) => row.id)), total: matches[0]?.total ?? 0, page, page_size, counts };
}

/** Résumés des dossiers demandés, dans le même ordre. */
async function summaries(ids: string[]) {
    if (!ids.length) return [];
    const merchants = await prisma.profilMerchant.findMany({
        where: { id: { in: ids } },
        include: {
            kyc_profile: {
                include: {
                    policy: { include: { requirements: { select: { id: true, is_required: true } } } },
                    requirement_submissions: { select: { requirement_id: true, status: true } },
                    demandeMarchandes: {
                        orderBy: { created_at: "desc" },
                        take: 1,
                        select: { id: true, status: true, created_at: true, updated_at: true }
                    }
                }
            }
        }
    });
    merchants.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));

    const directory = await lookupDirectory(
        [...new Set(merchants.map((m) => m.client_api_id))],
        [...new Set(merchants.map((m) => m.workspace_id).filter((id): id is string => Boolean(id)))],
    );

    return merchants.map((merchant) => {
        const kyc = merchant.kyc_profile;
        const requiredIds = new Set(
            (kyc?.policy?.requirements ?? []).filter((r) => r.is_required).map((r) => r.id)
        );
        const submissions = kyc?.requirement_submissions ?? [];
        const count = (status: RequirementSubmissionStatus) =>
            submissions.filter((s) => s.status === status).length;

        return {
            merchant_id: merchant.id,
            client_api_id: merchant.client_api_id,
            workspace_id: merchant.workspace_id,
            /** Propriétaire du dossier et workspace rattaché (annuaire de l'auth-service). */
            owner: directory.accounts[merchant.client_api_id] ?? null,
            workspace: merchant.workspace_id ? directory.workspaces[merchant.workspace_id] ?? null : null,
            raison_sociale: merchant.raison_sociale,
            secteur_activite: merchant.secteur_activite,
            pays: merchant.pays,
            created_at: merchant.created_at,
            updated_at: merchant.updated_at,
            kyc: kyc ? { id: kyc.id, type: kyc.type, status: kyc.status, step: kyc.step, updated_at: kyc.updated_at } : null,
            demande: kyc?.demandeMarchandes[0] ?? null,
            counts: {
                required: requiredIds.size,
                // pièces soumises en attente d'une décision admin
                to_review: count(RequirementSubmissionStatus.SUBMITTED),
                approved_required: submissions.filter(
                    (s) => s.status === RequirementSubmissionStatus.APPROVED && requiredIds.has(s.requirement_id)
                ).length,
                rejected: count(RequirementSubmissionStatus.REJECTED),
            },
        };
    });
}
