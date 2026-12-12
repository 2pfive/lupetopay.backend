import { AppError } from "@app/shared";
import { historyReason } from "./failure-messages";
import { prisma } from "../lib/prisma.client";
import type { Prisma } from "../generated/prisma/client";
import type { environment_type, payment_status } from "../generated/prisma/enums";
import { PaymentService } from "./payment.service";

const STATUSES: payment_status[] = ["PENDING", "PROCESSING", "SUCCESSFUL", "FAILED", "EXPIRED"];
const ENVIRONMENTS: environment_type[] = ["SANDBOX", "PRODUCTION"];
/** Plafond de lignes renvoyées au dashboard (filtrage et pagination fins côté client). */
const MAX_ROWS = 500;

interface DashboardFilters {
    status?: payment_status;
    environment?: environment_type;
    application_id?: string;
    from?: Date;
    to?: Date;
}

function parseDate(value: unknown, label: string): Date | undefined {
    if (value === undefined || value === "") return undefined;
    const date = new Date(String(value));
    if (Number.isNaN(date.getTime())) throw new AppError(`${label} : date invalide`, 400, "VALIDATION_ERROR");
    return date;
}

function parseFilters(query: Record<string, unknown>): DashboardFilters {
    const status = typeof query.status === "string" && query.status ? query.status.toUpperCase() : undefined;
    if (status && !STATUSES.includes(status as payment_status)) throw new AppError("status invalide", 400, "VALIDATION_ERROR");

    const environment = typeof query.environment === "string" && query.environment ? query.environment.toUpperCase() : undefined;
    if (environment && !ENVIRONMENTS.includes(environment as environment_type)) {
        throw new AppError("environment invalide", 400, "VALIDATION_ERROR");
    }

    const application_id = typeof query.application_id === "string" && query.application_id ? query.application_id : undefined;
    if (application_id && !/^[0-9a-f-]{36}$/i.test(application_id)) throw new AppError("application_id invalide", 400, "VALIDATION_ERROR");

    return {
        status: status as payment_status | undefined,
        environment: environment as environment_type | undefined,
        application_id,
        from: parseDate(query.from, "from"),
        to: parseDate(query.to, "to"),
    };
}

/**
 * Lecture des paiements d'un workspace pour le dashboard.
 * L'appartenance de l'utilisateur au workspace est vérifiée en amont
 * (middleware requireWorkspaceMember).
 */
export class PaymentDashboardService {

    static async list(workspaceId: string, query: Record<string, unknown>) {
        const filters = parseFilters(query);

        // Périmètre commun (sans le filtre de statut) : sert aux indicateurs.
        const scope: Prisma.PaymentWhereInput = {
            workspace_id: workspaceId,
            ...(filters.environment ? { environment: filters.environment } : {}),
            ...(filters.application_id ? { application_id: filters.application_id } : {}),
            ...(filters.from || filters.to
                ? { created_at: { ...(filters.from ? { gte: filters.from } : {}), ...(filters.to ? { lte: filters.to } : {}) } }
                : {}),
        };
        const where: Prisma.PaymentWhereInput = { ...scope, ...(filters.status ? { status: filters.status } : {}) };

        const [items, total, byStatus] = await Promise.all([
            prisma.payment.findMany({ where, orderBy: { created_at: "desc" }, take: MAX_ROWS }),
            prisma.payment.count({ where }),
            prisma.payment.groupBy({
                by: ["status", "currency"],
                where: scope,
                _count: { _all: true },
                _sum: { amount: true },
            }),
        ]);

        return {
            items: items.map(PaymentService.toView),
            total,
            truncated: total > items.length,
            summary: PaymentDashboardService.summarize(byStatus),
        };
    }

    /**
     * Journal des événements de paiement du workspace : chaque changement de statut
     * (création, réponse de l'opérateur, réconciliation…), du plus récent au plus ancien.
     */
    static async events(workspaceId: string, query: Record<string, unknown>) {
        const filters = parseFilters(query);
        const limit = Math.min(Number(query.limit) > 0 ? Number(query.limit) : 200, 500);

        const where: Prisma.PaymentStatusHistoryWhereInput = {
            payment: {
                workspace_id: workspaceId,
                ...(filters.environment ? { environment: filters.environment } : {}),
                ...(filters.application_id ? { application_id: filters.application_id } : {}),
            },
            ...(filters.from ? { created_at: { gte: filters.from } } : {}),
        };

        const [rows, total] = await Promise.all([
            prisma.paymentStatusHistory.findMany({
                where,
                orderBy: { created_at: "desc" },
                take: limit,
                include: {
                    payment: {
                        select: { id: true, application_id: true, environment: true, merchant_reference: true, amount: true, currency: true, failure_code: true },
                    },
                },
            }),
            prisma.paymentStatusHistory.count({ where }),
        ]);

        return {
            items: rows.map((row) => ({
                id: row.id,
                created_at: row.created_at,
                from_status: row.from_status,
                to_status: row.to_status,
                source: row.source,
                reason: row.reason,
                payment: { ...row.payment, amount: row.payment.amount.toString() },
            })),
            total,
            truncated: total > rows.length,
        };
    }

    /**
     * Indicateurs d'une application sur les `days` derniers jours, comparés aux `days` jours précédents :
     * volume, taux de réussite, montant encaissé, délai moyen de confirmation, courbe quotidienne.
     * L'application doit appartenir au workspace (un paiement est toujours rattaché aux deux).
     */
    static async applicationStats(workspaceId: string, applicationId: string, rawDays: unknown) {
        if (!/^[0-9a-f-]{36}$/i.test(applicationId)) throw new AppError("application_id invalide", 400, "VALIDATION_ERROR");
        const days = Math.min(Math.max(Math.trunc(Number(rawDays)) || 30, 1), 90);

        const now = new Date();
        const since = new Date(now.getTime() - days * 86_400_000);
        const previousSince = new Date(now.getTime() - 2 * days * 86_400_000);

        const [windows, daily] = await Promise.all([
            prisma.$queryRaw<{ period: "current" | "previous"; total: bigint; successful: bigint; finished: bigint; amount: string | null; avg_seconds: number | null }[]>`
                SELECT CASE WHEN created_at >= ${since} THEN 'current' ELSE 'previous' END AS period,
                       COUNT(*) AS total,
                       COUNT(*) FILTER (WHERE status = 'SUCCESSFUL') AS successful,
                       COUNT(*) FILTER (WHERE status IN ('SUCCESSFUL', 'FAILED', 'EXPIRED')) AS finished,
                       SUM(amount) FILTER (WHERE status = 'SUCCESSFUL')::text AS amount,
                       AVG(EXTRACT(EPOCH FROM (completed_at - created_at))) FILTER (WHERE status = 'SUCCESSFUL' AND completed_at IS NOT NULL) AS avg_seconds
                FROM payments
                WHERE workspace_id = ${workspaceId}::uuid AND application_id = ${applicationId}::uuid AND created_at >= ${previousSince}
                GROUP BY 1`,
            prisma.$queryRaw<{ day: Date; total: bigint }[]>`
                SELECT date_trunc('day', created_at) AS day, COUNT(*) AS total
                FROM payments
                WHERE workspace_id = ${workspaceId}::uuid AND application_id = ${applicationId}::uuid AND created_at >= ${since}
                GROUP BY 1 ORDER BY 1`,
        ]);

        const shape = (period: "current" | "previous") => {
            const row = windows.find((entry) => entry.period === period);
            const total = Number(row?.total ?? 0);
            const finished = Number(row?.finished ?? 0);
            return {
                total,
                success_rate: finished ? Math.round((Number(row!.successful) / finished) * 1000) / 10 : null,
                amount: Math.round(Number(row?.amount ?? 0)),
                avg_seconds: row?.avg_seconds == null ? null : Math.round(Number(row.avg_seconds) * 10) / 10,
            };
        };

        // une valeur par jour, y compris les jours sans paiement (courbe continue)
        const byDay = new Map(daily.map((row) => [row.day.toISOString().slice(0, 10), Number(row.total)]));
        const series: { day: string; total: number }[] = [];
        for (let i = days - 1; i >= 0; i--) {
            const day = new Date(now.getTime() - i * 86_400_000).toISOString().slice(0, 10);
            series.push({ day, total: byDay.get(day) ?? 0 });
        }

        return { days, current: shape("current"), previous: shape("previous"), series };
    }

    private static summarize(rows: { status: payment_status; currency: string; _count: { _all: number }; _sum: { amount: Prisma.Decimal | null } }[]) {
        const counts = Object.fromEntries(STATUSES.map((status) => [status, 0])) as Record<payment_status, number>;
        const successfulAmount: Record<string, string> = {};

        for (const row of rows) {
            counts[row.status] += row._count._all;
            if (row.status === "SUCCESSFUL" && row._sum.amount) {
                const previous = Number(successfulAmount[row.currency] ?? 0);
                successfulAmount[row.currency] = (previous + Number(row._sum.amount)).toFixed(0);
            }
        }

        const total = STATUSES.reduce((sum, status) => sum + counts[status], 0);
        const finished = counts.SUCCESSFUL + counts.FAILED + counts.EXPIRED;

        return {
            total,
            counts,
            in_progress: counts.PENDING + counts.PROCESSING,
            successful_amount: successfulAmount,
            // Taux calculé sur les paiements terminés uniquement.
            success_rate: finished ? Math.round((counts.SUCCESSFUL / finished) * 1000) / 10 : null,
        };
    }

    static async get(workspaceId: string, paymentId: string) {
        if (!/^[0-9a-f-]{36}$/i.test(paymentId)) throw new AppError("Identifiant de paiement invalide", 400, "VALIDATION_ERROR");

        const payment = await prisma.payment.findFirst({
            where: { id: paymentId, workspace_id: workspaceId },
            include: { history: { orderBy: { created_at: "asc" } } },
        });
        if (!payment) throw new AppError("Paiement introuvable", 404, "PAYMENT_NOT_FOUND");

        return {
            ...PaymentService.toView(payment),
            dispatch_attempts: payment.dispatch_attempts,
            history: payment.history.map((entry) => ({
                from_status: entry.from_status,
                to_status: entry.to_status,
                source: entry.source,
                reason: historyReason(entry.to_status, entry.reason, payment.failure_code),
                created_at: entry.created_at,
            })),
        };
    }
}
