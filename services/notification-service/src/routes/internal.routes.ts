import crypto from "node:crypto";
import { Router, type NextFunction, type Request, type Response } from "express";
import { services } from "../config";
import { prisma } from "../database/prisma";
import type { Prisma } from "../generated/prisma/client";
import { WorkspaceNotificationService } from "../workspace-notifications/workspace-notification.service";

/** Routes réservées aux autres services (secret interne) : jamais exposées par la gateway. */
const router = Router();

function requireServiceSecret(req: Request, res: Response, next: NextFunction) {
    const given = Buffer.from(String(req.headers["x-service-secret"] ?? ""));
    const expected = Buffer.from(services.internalSecret);
    if (!expected.length || given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) {
        return res.status(401).json({ success: false, message: "Accès interne refusé" });
    }
    next();
}

/** Publication d'une notification de dashboard par un autre service (KYC, mise en production, suppression…). */
router.post("/notifications", requireServiceSecret, async (req, res, next) => {
    try {
        const data = await WorkspaceNotificationService.publish(req.body ?? {});
        res.json({ success: true, data, message: "OK" });
    } catch (error) {
        next(error);
    }
});

const UUID = /^[0-9a-f-]{36}$/i;
const STATUSES = ["PENDING", "DELIVERED", "FAILED"] as const;

/**
 * Historique des envois de webhooks des applications données (`application_ids`, séparés par des
 * virgules). L'appelant a déjà vérifié que ces applications appartiennent au bon workspace.
 */
router.get("/webhook-deliveries", requireServiceSecret, async (req, res, next) => {
    try {
        const ids = String(req.query.application_ids ?? "").split(",").map((id) => id.trim()).filter(Boolean);
        if (!ids.length) return res.json({ success: true, data: { items: [], total: 0, page: 1, page_size: 20 } });
        if (ids.length > 200 || ids.some((id) => !UUID.test(id))) return res.status(400).json({ success: false, message: "application_ids invalide" });

        const status = typeof req.query.status === "string" ? req.query.status.toUpperCase() : "";
        if (status && !STATUSES.includes(status as (typeof STATUSES)[number])) return res.status(400).json({ success: false, message: "status invalide" });

        const from = req.query.from ? new Date(String(req.query.from)) : undefined;
        if (from && Number.isNaN(from.getTime())) return res.status(400).json({ success: false, message: "from invalide" });

        const page_size = Math.min(Math.max(Math.trunc(Number(req.query.page_size)) || 20, 1), 100);
        const page = Math.max(Math.trunc(Number(req.query.page)) || 1, 1);

        const where: Prisma.WebhookDeliveryWhereInput = {
            application_id: { in: ids },
            ...(status ? { status: status as (typeof STATUSES)[number] } : {}),
            ...(from ? { created_at: { gte: from } } : {}),
        };

        const [rows, total, counts] = await Promise.all([
            prisma.webhookDelivery.findMany({ where, orderBy: { created_at: "desc" }, skip: (page - 1) * page_size, take: page_size }),
            prisma.webhookDelivery.count({ where }),
            prisma.webhookDelivery.groupBy({ by: ["status"], where: { application_id: { in: ids }, ...(from ? { created_at: { gte: from } } : {}) }, _count: { _all: true } }),
        ]);

        res.json({
            success: true,
            data: {
                page, page_size, total,
                counts: Object.fromEntries(STATUSES.map((s) => [s, counts.find((c) => c.status === s)?._count._all ?? 0])),
                items: rows.map((row) => {
                    const data = ((row.payload as any)?.data ?? {}) as { merchant_reference?: string; amount?: string; currency?: string };
                    return {
                        id: row.id,
                        application_id: row.application_id,
                        payment_id: row.payment_id,
                        event_type: row.event_type,
                        status: row.status,
                        attempts: row.attempts,
                        url: row.url,
                        last_http_status: row.last_http_status,
                        last_error: row.last_error,
                        next_attempt_at: row.status === "PENDING" ? row.next_attempt_at : null,
                        delivered_at: row.delivered_at,
                        created_at: row.created_at,
                        merchant_reference: data.merchant_reference ?? null,
                        amount: data.amount ?? null,
                        currency: data.currency ?? null,
                    };
                }),
            },
        });
    } catch (error) {
        next(error);
    }
});

export default router;
