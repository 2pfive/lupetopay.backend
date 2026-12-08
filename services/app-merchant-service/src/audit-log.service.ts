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

    /**
     * Journal de toutes les applications d'un workspace. Les logs d'une application supprimée
     * perdent leur lien (SetNull) : on les retrouve grâce au workspace conservé dans old_value.
     */
    static async listForWorkspace(
        workspaceId: string,
        filters: { application_id?: string; action?: string; from?: Date; page?: number; page_size?: number } = {}
    ) {
        const page = filters.page && filters.page > 0 ? filters.page : 1;
        const page_size = Math.min(filters.page_size && filters.page_size > 0 ? filters.page_size : 50, 200);

        const where: Prisma.AuditLogsWhereInput = {
            AND: [
                {
                    OR: [
                        { application: { workspace_id: workspaceId } },
                        { application_id: null, old_value: { path: ["workspace_id"], equals: workspaceId } }
                    ]
                },
                ...(filters.application_id ? [{ application_id: filters.application_id }] : []),
                ...(filters.action ? [{ action: filters.action }] : []),
                ...(filters.from ? [{ created_at: { gte: filters.from } }] : [])
            ]
        };

        const [items, total, actions] = await Promise.all([
            prisma.auditLogs.findMany({
                where,
                orderBy: { created_at: "desc" },
                skip: (page - 1) * page_size,
                take: page_size,
                include: { application: { select: { id: true, name: true, code: true } } }
            }),
            prisma.auditLogs.count({ where }),
            prisma.auditLogs.findMany({ where: { application: { workspace_id: workspaceId } }, distinct: ["action"], select: { action: true } })
        ]);

        return { items, total, page, page_size, actions: actions.map((a) => a.action).sort() };
    }
}
