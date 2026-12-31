import { QUEUES, type DeliveryContext, type Event } from "@lupetopay/event-bus";
import { AppError } from "@app/shared";
import { prisma } from "../lib/prisma.client";
import { logger } from "../lib/helper";
import { eventBus } from "../config/config";
import type { Prisma } from "../generated/prisma/client";

/**
 * Journal des événements de la plateforme (console d'administration).
 * La file audit.queue reçoit une copie de chaque message du bus (clé « # »),
 * y compris les retries (<domaine>.retry) et les passages en DLQ (<domaine>.dlq).
 */

const RETENTION_DAYS = 30;
const MAX_PAYLOAD_BYTES = 8 * 1024;
export const EVENT_STATUSES = ["PUBLISHED", "RETRYING", "FAILED"] as const;

/** Champs jamais conservés : jetons d'invitation, mots de passe, secrets… */
const SENSITIVE_KEY = /token|password|secret|passphrase|otp|api_?key|authorization|cookie|accept_url|reset_url/i;

/** Copie de la charge utile sans secrets, et tronquée si trop volumineuse. */
export function redactPayload(value: unknown, depth = 0): unknown {
    if (depth > 6) return "[profondeur max]";
    if (Array.isArray(value)) return value.slice(0, 50).map((item) => redactPayload(item, depth + 1));
    if (value && typeof value === "object") {
        return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([key, item]) =>
            [key, SENSITIVE_KEY.test(key) ? "[masqué]" : redactPayload(item, depth + 1)]));
    }
    // une URL peut porter un jeton dans sa query string
    if (typeof value === "string" && /^https?:\/\//.test(value) && value.includes("?")) return `${value.split("?")[0]}?[masqué]`;
    return value;
}

function boundedPayload(payload: unknown): Prisma.InputJsonValue | undefined {
    if (payload === undefined || payload === null) return undefined;
    const redacted = redactPayload(payload);
    const json = JSON.stringify(redacted);
    if (json.length <= MAX_PAYLOAD_BYTES) return redacted as Prisma.InputJsonValue;
    return {
        tronque: true,
        taille_octets: json.length,
        champs: redacted && typeof redacted === "object" ? Object.keys(redacted as object) : [],
    };
}

function statusFromRoutingKey(routingKey: string): (typeof EVENT_STATUSES)[number] {
    if (routingKey.endsWith(".dlq")) return "FAILED";
    if (routingKey.endsWith(".retry")) return "RETRYING";
    return "PUBLISHED";
}

/** Enregistre un passage d'événement. Une ligne par événement, mise à jour à chaque retry. */
export async function recordBusEvent(event: Event<unknown>, context: DeliveryContext) {
    const status = statusFromRoutingKey(context.routingKey);
    const retryCount = Number(event.metadata?.retryCount ?? 0);
    const occurredAt = event.occurredAt ? new Date(event.occurredAt) : new Date();

    await prisma.eventLog.upsert({
        where: { id: event.id },
        create: {
            id: event.id,
            type: event.type,
            source: event.source,
            correlation_id: event.correlationId,
            trace_id: event.traceId ?? null,
            routing_key: context.routingKey,
            status,
            retry_count: retryCount,
            payload: boundedPayload(event.payload),
            occurred_at: Number.isNaN(occurredAt.getTime()) ? new Date() : occurredAt,
        },
        update: {
            routing_key: context.routingKey,
            // un événement passé en DLQ reste en échec, même si une copie tardive arrive
            ...(status === "FAILED" ? { status } : {}),
            ...(status === "RETRYING" ? { status } : {}),
            retry_count: { set: retryCount },
            deliveries: { increment: 1 },
            last_seen_at: new Date(),
        },
    });
}

/**
 * Consommateur du journal. Il ne lève JAMAIS d'erreur : le mécanisme de retry
 * de l'event-bus republierait le message sur une clé que cette même file reçoit
 * (liaison « # »), ce qui bouclerait.
 */
export async function startEventJournalConsumer() {
    await eventBus.subscribe<unknown>(QUEUES.AUDIT, "audit.queue", async (event, context) => {
        try {
            await recordBusEvent(event, context);
        } catch (error) {
            logger.error(`Journal d'événements : enregistrement de ${event?.id} impossible`, error);
        }
    });

    const purge = async () => {
        try {
            const { count } = await prisma.eventLog.deleteMany({
                where: { occurred_at: { lt: new Date(Date.now() - RETENTION_DAYS * 86_400_000) } },
            });
            if (count) logger.info(`Journal d'événements : ${count} entrée(s) de plus de ${RETENTION_DAYS} jours supprimée(s)`);
        } catch (error) {
            logger.error("Journal d'événements : purge impossible", error);
        }
    };
    await purge();
    setInterval(purge, 6 * 3_600_000).unref();
}

/** Lecture paginée pour la console (filtres facultatifs). */
export async function listEventLogs(query: Record<string, unknown>) {
    const str = (key: string) => (typeof query[key] === "string" && query[key] ? String(query[key]).trim() : undefined);
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(query.page_size) || 30));

    const status = str("status");
    if (status && !(EVENT_STATUSES as readonly string[]).includes(status)) throw new AppError("status invalide", 400, "VALIDATION_ERROR");
    const from = str("from") ? new Date(str("from")!) : undefined;
    if (from && Number.isNaN(from.getTime())) throw new AppError("from : date invalide", 400, "VALIDATION_ERROR");
    const search = str("q");

    const where: Prisma.EventLogWhereInput = {
        ...(str("type") ? { type: str("type") } : {}),
        ...(str("source") ? { source: str("source") } : {}),
        ...(status ? { status } : {}),
        ...(from ? { occurred_at: { gte: from } } : {}),
        // un identifiant d'événement ou de corrélation permet de suivre une chaîne complète
        ...(search ? { OR: [{ id: search }, { correlation_id: search }, { trace_id: search }] } : {}),
    };

    const [items, total, types, sources] = await Promise.all([
        prisma.eventLog.findMany({ where, orderBy: { occurred_at: "desc" }, skip: (page - 1) * pageSize, take: pageSize }),
        prisma.eventLog.count({ where }),
        prisma.eventLog.findMany({ distinct: ["type"], select: { type: true }, orderBy: { type: "asc" } }),
        prisma.eventLog.findMany({ distinct: ["source"], select: { source: true }, orderBy: { source: "asc" } }),
    ]);

    return {
        items, total, page, page_size: pageSize,
        types: types.map((t) => t.type),
        sources: sources.map((s) => s.source),
        retention_days: RETENTION_DAYS,
    };
}
