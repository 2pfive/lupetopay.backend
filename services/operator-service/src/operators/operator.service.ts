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
