import { AppError } from "@app/shared";
import { historyReason } from "./failure-messages";
import { prisma } from "../lib/prisma.client";
import { Prisma } from "../generated/prisma/client";
import type { environment_type, payment_status } from "../generated/prisma/enums";
import { PaymentService } from "./payment.service";
import { OperatorClient } from "../clients/operator.client";
import { withNames } from "../clients/directory.client";

const STATUSES: payment_status[] = ["PENDING", "PROCESSING", "SUCCESSFUL", "FAILED", "EXPIRED"];
const ALLOWED_PERIODS = [7, 30, 90];

interface DailyRow {
    day: Date;
    status: payment_status;
    count: bigint;
    amount: Prisma.Decimal | null;
}

/**
 * Vue d'ensemble des paiements de toute la plateforme (console d'administration).
 * Lecture seule, agrégats calculés en base.
 */
const MAX_PAGE_SIZE = 100;

function parseDate(value: unknown, label: string): Date | undefined {
    if (value === undefined || value === "") return undefined;
    const date = new Date(String(value));
    if (Number.isNaN(date.getTime())) throw new AppError(`${label} : date invalide`, 400, "VALIDATION_ERROR");
    return date;
}

/** Filtres de la liste admin des transactions (tous optionnels). */
function buildWhere(query: Record<string, unknown>): Prisma.PaymentWhereInput {
    const str = (key: string) => (typeof query[key] === "string" && query[key] ? String(query[key]).trim() : undefined);

    const status = str("status")?.toUpperCase();
    if (status && !STATUSES.includes(status as payment_status)) throw new AppError("status invalide", 400, "VALIDATION_ERROR");
    const environment = str("environment")?.toUpperCase();
    if (environment && environment !== "SANDBOX" && environment !== "PRODUCTION") throw new AppError("environment invalide", 400, "VALIDATION_ERROR");
    const workspaceId = str("workspace_id");
    if (workspaceId && !/^[0-9a-f-]{36}$/i.test(workspaceId)) throw new AppError("workspace_id invalide", 400, "VALIDATION_ERROR");

    const from = parseDate(query.from, "from");
    const to = parseDate(query.to, "to");
    const operator = str("operator");
    const search = str("q");

    return {
        ...(status ? { status: status as payment_status } : {}),
        ...(environment ? { environment: environment as environment_type } : {}),
        ...(workspaceId ? { workspace_id: workspaceId } : {}),
        ...(operator ? { operator_code: operator === "UNKNOWN" ? null : operator } : {}),
        ...(from || to ? { created_at: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } } : {}),
        ...(search ? {
            OR: [
                { merchant_reference: { contains: search, mode: "insensitive" } },
                { payer_msisdn: { contains: search.replace(/[\s+]/g, "") } },
                { operator_transaction_id: { contains: search } },
                ...(/^[0-9a-f-]{36}$/i.test(search) ? [{ id: search }] : []),
            ],
        } : {}),
    };
}

export class PaymentAdminService {

    /** Liste paginée de toutes les transactions de la plateforme, avec le volume du filtre. */
    static async list(query: Record<string, unknown>) {
        const where = buildWhere(query);
        const page = Math.max(1, Number(query.page) || 1);
        const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, Number(query.page_size) || 25));

        const [items, total, byStatus] = await Promise.all([
            prisma.payment.findMany({ where, orderBy: { created_at: "desc" }, skip: (page - 1) * pageSize, take: pageSize }),
            prisma.payment.count({ where }),
            prisma.payment.groupBy({ by: ["status", "currency"], where, _count: { _all: true }, _sum: { amount: true } }),
        ]);

        const counts = Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<payment_status, number>;
        const collected: Record<string, number> = {};
        for (const row of byStatus) {
            counts[row.status] += row._count._all;
            if (row.status === "SUCCESSFUL") collected[row.currency] = (collected[row.currency] ?? 0) + Number(row._sum.amount ?? 0);
        }

        return {
            items: await withNames(items.map((p) => ({ ...PaymentService.toView(p), workspace_id: p.workspace_id }))),
            page,
            page_size: pageSize,
            total,
            summary: { counts, collected },
        };
    }

    /** Détail d'une transaction : historique + état côté opérateur (pour le support). */
    static async get(id: string) {
        if (!/^[0-9a-f-]{36}$/i.test(id)) throw new AppError("Identifiant invalide", 400, "VALIDATION_ERROR");

        const payment = await prisma.payment.findUnique({
            where: { id },
            include: { history: { orderBy: { created_at: "asc" } } },
        });
        if (!payment) throw new AppError("Transaction introuvable", 404, "PAYMENT_NOT_FOUND");

        // L'operator-service peut être indisponible : le détail reste consultable sans.
        let operator: Awaited<ReturnType<typeof OperatorClient.getCollection>> | null = null;
        let operatorError: string | null = null;
        try {
            operator = await OperatorClient.getCollection(payment.id, false);
        } catch (error) {
            operatorError = (error as Error).message;
        }

        const [view] = await withNames([{ ...PaymentService.toView(payment), workspace_id: payment.workspace_id }]);

        return {
            ...view,
            api_key_id: payment.api_key_id,
            dispatch_attempts: payment.dispatch_attempts,
            history: payment.history.map((h) => ({
                from_status: h.from_status, to_status: h.to_status, source: h.source, reason: historyReason(h.to_status, h.reason, payment.failure_code), created_at: h.created_at,
            })),
            operator_collection: operator,
            operator_error: operatorError,
        };
    }


    static async overview(query: Record<string, unknown>) {
        const days = Number(query.days ?? 30);
        if (!ALLOWED_PERIODS.includes(days)) throw new AppError("days doit valoir 7, 30 ou 90", 400, "VALIDATION_ERROR");

        const environment = typeof query.environment === "string" && query.environment ? query.environment.toUpperCase() : undefined;
        if (environment && environment !== "SANDBOX" && environment !== "PRODUCTION") {
            throw new AppError("environment invalide", 400, "VALIDATION_ERROR");
        }

        // Début de période à minuit UTC, pour des journées complètes.
        const from = new Date();
        from.setUTCHours(0, 0, 0, 0);
        from.setUTCDate(from.getUTCDate() - (days - 1));

        const where: Prisma.PaymentWhereInput = {
            created_at: { gte: from },
            ...(environment ? { environment: environment as environment_type } : {}),
        };
        const envSql = environment ? Prisma.sql`AND environment = ${environment}::environment_type` : Prisma.empty;

        const [byStatus, byOperator, dailyRows, recent] = await Promise.all([
            prisma.payment.groupBy({ by: ["status", "currency"], where, _count: { _all: true }, _sum: { amount: true } }),
            prisma.payment.groupBy({ by: ["operator_code", "status"], where, _count: { _all: true }, _sum: { amount: true } }),
            prisma.$queryRaw<DailyRow[]>`
                SELECT date_trunc('day', created_at AT TIME ZONE 'UTC') AS day,
                       status, COUNT(*)::bigint AS count, SUM(amount) AS amount
                FROM payments
                WHERE created_at >= ${from} ${envSql}
                GROUP BY 1, 2
                ORDER BY 1`,
            prisma.payment.findMany({ where: environment ? { environment: environment as environment_type } : {}, orderBy: { created_at: "desc" }, take: 8 }),
        ]);

        // ----- totaux
        const counts = Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<payment_status, number>;
        const collected: Record<string, number> = {};
        for (const row of byStatus) {
            counts[row.status] += row._count._all;
            if (row.status === "SUCCESSFUL") {
                collected[row.currency] = (collected[row.currency] ?? 0) + Number(row._sum.amount ?? 0);
            }
        }
        const total = STATUSES.reduce((sum, s) => sum + counts[s], 0);
        const finished = counts.SUCCESSFUL + counts.FAILED + counts.EXPIRED;

        // ----- série quotidienne (jours sans paiement inclus, à zéro)
        const daily = new Map<string, { date: string; successful: number; failed: number; in_progress: number; collected: number }>();
        for (let i = 0; i < days; i++) {
            const date = new Date(from);
            date.setUTCDate(from.getUTCDate() + i);
            const key = date.toISOString().slice(0, 10);
            daily.set(key, { date: key, successful: 0, failed: 0, in_progress: 0, collected: 0 });
        }
        for (const row of dailyRows) {
            const entry = daily.get(new Date(row.day).toISOString().slice(0, 10));
            if (!entry) continue;
            const count = Number(row.count);
            if (row.status === "SUCCESSFUL") {
                entry.successful += count;
                entry.collected += Number(row.amount ?? 0);
            } else if (row.status === "FAILED" || row.status === "EXPIRED") {
                entry.failed += count;
            } else {
                entry.in_progress += count;
            }
        }

        // ----- par opérateur
        const operators = new Map<string, { operator: string; total: number; successful: number; collected: number }>();
        for (const row of byOperator) {
            const key = row.operator_code ?? "UNKNOWN";
            const entry = operators.get(key) ?? { operator: key, total: 0, successful: 0, collected: 0 };
            entry.total += row._count._all;
            if (row.status === "SUCCESSFUL") {
                entry.successful += row._count._all;
                entry.collected += Number(row._sum.amount ?? 0);
            }
            operators.set(key, entry);
        }

        return {
            period: { days, from: from.toISOString(), environment: environment ?? null },
            totals: {
                total,
                counts,
                in_progress: counts.PENDING + counts.PROCESSING,
                collected,
                success_rate: finished ? Math.round((counts.SUCCESSFUL / finished) * 1000) / 10 : null,
            },
            daily: [...daily.values()],
            by_operator: [...operators.values()].sort((a, b) => b.total - a.total),
            recent: await withNames(recent.map((payment) => ({ ...PaymentService.toView(payment), workspace_id: payment.workspace_id }))),
        };
    }
}
