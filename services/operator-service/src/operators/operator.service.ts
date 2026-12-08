import { AppError } from "@app/shared";
import type { Environment } from "../config/config";
import { prisma } from "../lib/prisma.client";
import { normalizeMsisdn } from "../lib/msisdn";
import { hasCollectionProvider } from "../providers/registry";
import type { Operator } from "../generated/prisma/client";

/** Pays par défaut pour interpréter un numéro au format national (06…). */
const DEFAULT_DIAL_CODE = "242";
/** Seul opérateur disponible en sandbox (les numéros de test MoMo ne sont pas congolais). */
const SANDBOX_DEFAULT_OPERATOR = "MTN_CG";

export class OperatorService {

    static async list() {
        const operators = await prisma.operator.findMany({ orderBy: [{ country_code: "asc" }, { name: "asc" }] });
        return operators.map((operator) => ({
            code: operator.code,
            name: operator.name,
            country_code: operator.country_code,
            dial_code: operator.dial_code,
            currency: operator.currency,
            msisdn_prefixes: operator.msisdn_prefixes,
            is_active: operator.is_active && hasCollectionProvider(operator.code),
        }));
    }

    /** Vue d'administration : état réel du connecteur et activité des 30 derniers jours. */
    static async adminList() {
        const since = new Date(Date.now() - 30 * 86_400_000);
        const [operators, stats] = await Promise.all([
            prisma.operator.findMany({ orderBy: [{ country_code: "asc" }, { name: "asc" }] }),
            prisma.operatorCollection.groupBy({
                by: ["operator_id", "status"],
                where: { created_at: { gte: since } },
                _count: { _all: true },
            }),
        ]);
        return operators.map((operator) => {
            const rows = stats.filter((row) => row.operator_id === operator.id);
            const count = (status: string) => rows.find((row) => row.status === status)?._count._all ?? 0;
            const total = rows.reduce((sum, row) => sum + row._count._all, 0);
            return {
                code: operator.code,
                name: operator.name,
                country_code: operator.country_code,
                dial_code: operator.dial_code,
                currency: operator.currency,
                msisdn_prefixes: operator.msisdn_prefixes,
                enabled: operator.is_active,
                has_connector: hasCollectionProvider(operator.code),
                updated_at: operator.updated_at,
                last_30_days: { total, successful: count("SUCCESSFUL"), failed: count("FAILED") + count("EXPIRED"), pending: count("PENDING") },
            };
        });
    }

    /** Modification depuis la console : nom, préfixes, activation (impossible sans connecteur). */
    static async update(code: string, input: { name?: unknown; msisdn_prefixes?: unknown; is_active?: unknown }) {
        const operator = await prisma.operator.findUnique({ where: { code } });
        if (!operator) throw new AppError("Opérateur introuvable", 404);

        const data: { name?: string; msisdn_prefixes?: string[]; is_active?: boolean } = {};
        if (input.name !== undefined) {
            const name = String(input.name).trim();
            if (name.length < 2 || name.length > 60) throw new AppError("Nom invalide (2 à 60 caractères)", 400);
            data.name = name;
        }
        if (input.msisdn_prefixes !== undefined) {
            if (!Array.isArray(input.msisdn_prefixes)) throw new AppError("msisdn_prefixes doit être une liste", 400);
            const prefixes = [...new Set(input.msisdn_prefixes.map((p) => String(p).trim()).filter(Boolean))];
            if (!prefixes.length || prefixes.some((p) => !/^\d{1,4}$/.test(p))) {
                throw new AppError("Préfixes invalides : 1 à 4 chiffres chacun, au moins un préfixe", 400);
            }
            data.msisdn_prefixes = prefixes;
        }
        if (input.is_active !== undefined) {
            if (typeof input.is_active !== "boolean") throw new AppError("is_active doit être un booléen", 400);
            if (input.is_active && !hasCollectionProvider(code)) {
                throw new AppError("Aucun connecteur n'est implémenté pour cet opérateur : activation impossible", 409, "OPERATOR_NOT_SUPPORTED");
            }
            data.is_active = input.is_active;
        }
        await prisma.operator.update({ where: { code }, data });
        return (await this.adminList()).find((o) => o.code === code);
    }

    private static matchesPrefix(operator: Operator, msisdn: string) {
        if (!msisdn.startsWith(operator.dial_code)) return false;
        const national = msisdn.slice(operator.dial_code.length);
        return operator.msisdn_prefixes.some((prefix) => national.startsWith(prefix));
    }

    /**
     * Détermine l'opérateur d'une collecte :
     * 1. code explicite fourni par l'appelant ;
     * 2. sinon, déduction à partir de l'indicatif et du préfixe du numéro ;
     * 3. en sandbox, repli sur MTN (numéros de test non routables).
     */
    static async resolve(params: { msisdn: string; operator_code?: string; environment: Environment }) {
        const msisdn = normalizeMsisdn(params.msisdn, DEFAULT_DIAL_CODE);
        if (!msisdn) throw new AppError("Numéro de téléphone du payeur invalide", 400, "INVALID_MSISDN");

        let operator: Operator | null = null;

        if (params.operator_code) {
            operator = await prisma.operator.findUnique({ where: { code: params.operator_code } });
            if (!operator) throw new AppError(`Opérateur inconnu : ${params.operator_code}`, 400, "UNKNOWN_OPERATOR");
        } else {
            const candidates = await prisma.operator.findMany();
            operator = candidates.find((candidate) => OperatorService.matchesPrefix(candidate, msisdn)) ?? null;

            if (!operator && params.environment === "SANDBOX") {
                operator = await prisma.operator.findUnique({ where: { code: SANDBOX_DEFAULT_OPERATOR } });
            }
            if (!operator) {
                throw new AppError("Impossible de déterminer l'opérateur de ce numéro", 422, "OPERATOR_NOT_RESOLVED");
            }
        }

        if (!operator.is_active || !hasCollectionProvider(operator.code)) {
            throw new AppError(`L'opérateur ${operator.name} n'est pas encore disponible`, 422, "OPERATOR_NOT_SUPPORTED");
        }

        return { operator, msisdn };
    }
}
