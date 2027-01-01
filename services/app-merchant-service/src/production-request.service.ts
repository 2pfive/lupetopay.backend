import axios from "axios";
import { AppError } from "@app/shared";
import { prisma } from "./lib/prisma.client";
import { config } from "./config/config";
import { notifyWorkspace } from "./lib/notify";
import { MerchantApplicationService } from "./app.services";
import { AuditLogService } from "./audit-log.service";
import { AuditContext } from "./types";

const NOTIFICATIONS_LINK = "/dashboard/notifications";

/**
 * Mise en production demandée par un membre : seul le propriétaire du workspace peut la
 * valider. La bascule elle-même reste faite par switchToProduction, avec ses contrôles.
 */
export class ProductionRequestService {

    static async isOwner(workspaceId: string, accountId: string, userHeader: string): Promise<boolean> {
        try {
            const response = await axios.get(`${config.auth_service_url}/client/workspace/${workspaceId}`, {
                timeout: 10_000,
                headers: { "x-user-data": userHeader },
            });
            return response.data?.data?.owner?.id === accountId;
        } catch {
            throw new AppError("Impossible de vérifier le propriétaire du workspace", 503);
        }
    }

    static async create(applicationId: string, actor: AuditContext) {
        // inutile de solliciter le propriétaire si la bascule est impossible
        const { application } = await MerchantApplicationService.assertCanSwitchToProduction(applicationId);

        const pending = await prisma.productionRequest.findFirst({
            where: { application_id: applicationId, status: "PENDING" },
        });
        if (pending) throw new AppError("Une demande est déjà en attente pour cette application", 409);

        const request = await prisma.productionRequest.create({
            data: { application_id: applicationId, workspace_id: application.workspace_id, requested_by: actor.performed_by },
        });

        await AuditLogService.log({
            action: "APPLICATION_PRODUCTION_REQUESTED",
            performed_by: actor.performed_by,
            performed_type: actor.performed_type,
            application_id: applicationId,
            ip_address: actor.ip_address,
            user_agent: actor.user_agent,
        });

        await notifyWorkspace({
            workspace_id: application.workspace_id,
            category: "PRODUCTION_REQUEST",
            title: "Mise en production à valider",
            message: `Une mise en production est demandée pour l'application « ${application.name} ».`,
            link: NOTIFICATIONS_LINK,
            recipients: [actor.performed_by],
        });

        return request;
    }

    static async listPending(workspaceId: string) {
        return prisma.productionRequest.findMany({
            where: { workspace_id: workspaceId, status: "PENDING" },
            include: { application: { select: { id: true, name: true, code: true } } },
            orderBy: { created_at: "desc" },
        });
    }

    static async decide(requestId: string, approve: boolean, comment: unknown, actor: AuditContext, userHeader: string) {
        if (!/^[0-9a-f-]{36}$/i.test(requestId)) throw new AppError("Demande introuvable", 404);
        const request = await prisma.productionRequest.findUnique({
            where: { id: requestId },
            include: { application: { select: { name: true } } },
        });
        if (!request) throw new AppError("Demande introuvable", 404);

        if (!(await this.isOwner(request.workspace_id, actor.performed_by, userHeader))) {
            throw new AppError("Vous n'êtes pas autorisé à effectuer cette opération", 403);
        }
        if (request.status !== "PENDING") throw new AppError("Cette demande a déjà été traitée", 409);

        const reason = String(comment ?? "").trim().slice(0, 500) || null;
        if (!approve && !reason) throw new AppError("Indiquez le motif du refus", 400);

        // en cas d'échec de la bascule, la demande reste en attente
        if (approve) await MerchantApplicationService.switchToProduction(request.application_id, actor);

        const updated = await prisma.productionRequest.update({
            where: { id: requestId },
            data: {
                status: approve ? "APPROVED" : "REJECTED",
                comment: reason,
                decided_by: actor.performed_by,
                decided_at: new Date(),
            },
        });

        await notifyWorkspace({
            workspace_id: request.workspace_id,
            category: "PRODUCTION_REQUEST",
            title: approve ? "Mise en production approuvée" : "Mise en production refusée",
            message: approve
                ? `L'application « ${request.application.name} » est maintenant en production.`
                : `La mise en production de « ${request.application.name} » a été refusée : ${reason}`,
            link: `/dashboard/app-marchandes/details/${request.application_id}`,
            recipients: [request.requested_by],
        });

        return updated;
    }
}
