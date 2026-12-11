import axios from "axios";
import { AppError } from "@app/shared";
import { prisma } from "./lib/prisma.client";
import { config } from "./config/config";
import { AuditLogService } from "./audit-log.service";
import { status_app } from "./generated/prisma/enums";
import { AuditContext } from "./types";
import { notifyWorkspace } from "./lib/notify";

const MIN_REASON_LENGTH = 10;
const purposeOf = (id: string) => `app-deletion:${id}`;

async function callAuth<T>(path: string, body: unknown): Promise<T> {
    try {
        const response = await axios.post(`${config.auth_service_url}${path}`, body, {
            timeout: 10_000,
            headers: { "x-service-secret": config.internal_service_secret },
        });
        return response.data.data as T;
    } catch (error: any) {
        const status = error.response?.status;
        // les erreurs métier (code incorrect, trop d'essais…) sont relayées telles quelles
        if (status === 400 || status === 429) throw new AppError(error.response.data?.message ?? "Opération refusée", status);
        throw new AppError("Service d'authentification indisponible, réessayez.", 503);
    }
}

/**
 * Suppression d'une application par un marchand : motif obligatoire, nom de l'application
 * ressaisi, puis code reçu par e-mail. La suppression est logique (statut DISABLED) et
 * révoque toutes les clés API.
 */
export class ApplicationDeletionService {

    private static async validate(id: string, reason: unknown, confirmName: unknown) {
        const application = await prisma.merchantApplications.findUnique({ where: { id } });
        if (!application) throw new AppError("Application introuvable", 404);
        if (application.status === status_app.DISABLED) throw new AppError("Application déjà supprimée", 409);

        const cleanReason = String(reason ?? "").trim();
        if (cleanReason.length < MIN_REASON_LENGTH) {
            throw new AppError(`Indiquez le motif de la suppression (${MIN_REASON_LENGTH} caractères minimum)`, 400);
        }
        if (String(confirmName ?? "").trim() !== application.name.trim()) {
            throw new AppError("Le nom saisi ne correspond pas à celui de l'application", 400);
        }
        return { application, reason: cleanReason.slice(0, 500) };
    }

    static async requestCode(id: string, accountId: string, reason: unknown, confirmName: unknown) {
        const { application } = await this.validate(id, reason, confirmName);
        return callAuth<{ sent_to: string; expires_in_seconds: number }>("/internal/otp/send", {
            account_id: accountId,
            purpose: purposeOf(id),
            action: `supprimer l'application « ${application.name} »`,
        });
    }

    static async confirm(id: string, actor: AuditContext, reason: unknown, confirmName: unknown, code: unknown) {
        const checked = await this.validate(id, reason, confirmName);
        await callAuth("/internal/otp/verify", {
            account_id: actor.performed_by,
            purpose: purposeOf(id),
            code: String(code ?? "").trim(),
        });

        // les clés d'abord : en cas d'échec, l'application reste intacte
        await callAuth(`/internal/api-keys/app/${id}/revoke`, {});

        const deleted = await prisma.$transaction(async (tx) => {
            const updated = await tx.merchantApplications.update({
                where: { id },
                data: { status: status_app.DISABLED },
            });
            await AuditLogService.log({
                action: "APPLICATION_DELETED",
                performed_by: actor.performed_by,
                performed_type: actor.performed_type,
                application_id: id,
                old_value: { status: checked.application.status },
                new_values: { status: updated.status, reason: checked.reason },
                ip_address: actor.ip_address,
                user_agent: actor.user_agent,
            }, tx);
            return updated;
        });

        await notifyWorkspace({
            workspace_id: deleted.workspace_id,
            category: "APP_DELETION",
            title: "Application supprimée",
            message: `L'application « ${deleted.name} » a été supprimée. Motif : ${checked.reason}`,
            link: "/dashboard/notifications",
            recipients: [actor.performed_by],
        });

        return deleted;
    }
}
