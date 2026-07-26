import { prisma } from "./lib/prisma.client";
import { CreateAuditLogDTO } from "./types";
import { Prisma } from "./generated/prisma/client";

function toJsonValue(value: unknown): Prisma.InputJsonValue | undefined {
    if (value === undefined) return undefined;
    return JSON.parse(JSON.stringify(value));
}

export class AuditLogService {

    static async log(data: CreateAuditLogDTO, tx?: Prisma.TransactionClient) {
        const client = tx ?? prisma;

        return client.auditLogs.create({
            data: {
                action: data.action,
                performed_by: data.performed_by,
                performed_type: data.performed_type,
                application_id: data.application_id,
                old_value: toJsonValue(data.old_value),
                new_values: toJsonValue(data.new_values),
                ip_address: data.ip_address,
                user_agent: data.user_agent
            }
        });
    }

    static async listForApplication(applicationId: string, page = 1, page_size = 20) {
        const skip = (page - 1) * page_size;

        const [items, total] = await Promise.all([
            prisma.auditLogs.findMany({
                where: { application_id: applicationId },
                orderBy: { created_at: "desc" },
                skip,
                take: page_size
            }),
            prisma.auditLogs.count({ where: { application_id: applicationId } })
        ]);

        return { items, total, page, page_size };
    }
}
