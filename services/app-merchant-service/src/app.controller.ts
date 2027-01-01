import { callerOf } from "./middlewares/workspace-member";
import { ApplicationDeletionService } from "./deletion.service";
import { ProductionRequestService } from "./production-request.service";
import { Request, Response } from "express";
import { AppError, createApiResponse } from "@app/shared";
import { handleApiResponseError } from "./lib/helper";
import { MerchantApplicationService } from "./app.services";
import { AuditLogService } from "./audit-log.service";
import { AuditContext, CreateMerchantAppDTO, UpdateMerchantAppDTO } from "./types";
import { performed_type as PerformedType, environment_type as EnvironmentType, status_app as StatusApp } from "./generated/prisma/enums";

function buildAuditContext(req: Request): AuditContext {
    if (!req.user) throw new AppError("Non authentifié", 401);

    const userAgent = req.headers["user-agent"];

    return {
        performed_by: req.user.account_id,
        performed_type: req.user.account_type === "admin" ? PerformedType.ADMIN : PerformedType.CLIENT,
        // le gateway transmet l'adresse réelle du client ; req.ip serait celle du gateway
        ip_address: (req.headers["x-client-ip"] as string | undefined) || req.ip,
        user_agent: Array.isArray(userAgent) ? userAgent[0] : userAgent
    };
}

export class MerchantApplicationControllers {

    // ===================== CRUD =====================

    async purgeApplication(req: Request, res: Response) {
        try {
            const actor = buildAuditContext(req);
            const { id } = req.params;
            if (!id) throw new AppError("ID de l'application requis", 400);

            // un marchand ne purge que sa propre création récente (annulation) ; sinon,
            // la suppression passe par le processus avec code de confirmation
            const onlyOwnDraft = callerOf(req)?.account_type === "client";

            const result = await MerchantApplicationService.purgeApplication(id as string, actor, onlyOwnDraft);
            res.status(200).json(createApiResponse(true, result, "Application supprimee definitivement"));
        } catch (error: any) {
            handleApiResponseError(error, res);
        }
    }

    async createApplication(req: Request, res: Response) {
        try {
            const actor = buildAuditContext(req);

            const dto: CreateMerchantAppDTO = {
                workspace_id: req.body.workspace_id,
                created_by: actor.performed_by,
                name: req.body.name,
                description: req.body.description,
                environment: req.body.environment,
                callback_url: req.body.callback_url,
                webhook_url: req.body.webhook_url,
                timeout_seconds: req.body.timeout_seconds,
                country_code: req.body.country_code,
                currency: req.body.currency,
                logo_url: req.body.logo_url
            };

            const userHeader = req.headers["x-user-data"];
            const result = await MerchantApplicationService.createApplication(
                dto,
                actor,
                typeof userHeader === "string" ? userHeader : undefined
            );
            res.status(201).json(createApiResponse(true, result, "Application créée avec succès"));
        } catch (error: any) {
            handleApiResponseError(error, res);
        }
    }

    async updateApplication(req: Request, res: Response) {
        try {
            const actor = buildAuditContext(req);
            const { id } = req.params;

            const dto: UpdateMerchantAppDTO = {
                name: req.body.name,
                description: req.body.description,
                callback_url: req.body.callback_url,
                webhook_url: req.body.webhook_url,
                timeout_seconds: req.body.timeout_seconds,
                country_code: req.body.country_code,
                currency: req.body.currency,
                logo_url: req.body.logo_url
            };

            const result = await MerchantApplicationService.updateApplication(id as string, dto, actor);
            res.status(200).json(createApiResponse(true, result, "Application mise à jour avec succès"));
        } catch (error: any) {
            handleApiResponseError(error, res);
        }
    }

    async getApplicationById(req: Request, res: Response) {
        try {
            const { id } = req.params;
            if(!id) throw new AppError("ID de l'application requis", 400);
            const result = await MerchantApplicationService.getApplicationById(id as string);
            res.status(200).json(createApiResponse(true, result, "Application récupérée avec succès"));
        } catch (error: any) {
            handleApiResponseError(error, res);
        }
    }

    async getApplicationByCode(req: Request, res: Response) {
        try {
            const { code } = req.params;
            const result = await MerchantApplicationService.getApplicationByCode(code as string);
            res.status(200).json(createApiResponse(true, result, "Application récupérée avec succès"));
        } catch (error: any) {
            handleApiResponseError(error, res);
        }
    }

    async listApplications(req: Request, res: Response) {
        try {
            const result = await MerchantApplicationService.listApplications({
                workspace_id: req.query.workspace_id as string | undefined,
                status: req.query.status as StatusApp | undefined,
                environment: req.query.environment as EnvironmentType | undefined,
                name: req.query.name as string | undefined,
                code: req.query.code as string | undefined,
                created_by: req.query.created_by as string | undefined,
                created_from: req.query.created_from ? new Date(req.query.created_from as string) : undefined,
                created_to: req.query.created_to ? new Date(req.query.created_to as string) : undefined,
                page: req.query.page ? Number(req.query.page) : undefined,
                page_size: req.query.page_size ? Number(req.query.page_size) : undefined
            });
            res.status(200).json(createApiResponse(true, result, "Applications récupérées avec succès"));
        } catch (error: any) {
            handleApiResponseError(error, res);
        }
    }

    async deleteApplication(req: Request, res: Response) {
        try {
            const actor = buildAuditContext(req);
            const { id } = req.params;
            if (callerOf(req)?.account_type === "client") {
                throw new AppError("La suppression exige un motif et un code de confirmation", 409);
            }
            const result = await MerchantApplicationService.deleteApplication(id as string, actor);
            res.status(200).json(createApiResponse(true, result, "Application supprimée avec succès"));
        } catch (error: any) {
            handleApiResponseError(error, res);
        }
    }

    async requestDeletionCode(req: Request, res: Response) {
        try {
            const actor = buildAuditContext(req);
            const { reason, confirm_name } = req.body ?? {};
            const result = await ApplicationDeletionService.requestCode(String(req.params.id), actor.performed_by, reason, confirm_name);
            res.status(200).json(createApiResponse(true, result, "Code de confirmation envoyé par e-mail"));
        } catch (error: any) {
            handleApiResponseError(error, res);
        }
    }

    async confirmDeletion(req: Request, res: Response) {
        try {
            const actor = buildAuditContext(req);
            const { reason, confirm_name, code } = req.body ?? {};
            const result = await ApplicationDeletionService.confirm(String(req.params.id), actor, reason, confirm_name, code);
            res.status(200).json(createApiResponse(true, result, "Application supprimée avec succès"));
        } catch (error: any) {
            handleApiResponseError(error, res);
        }
    }

    async getWebhookSecret(req: Request, res: Response) {
        try {
            const result = await MerchantApplicationService.getWebhookSecret(String(req.params.id));
            res.status(200).json(createApiResponse(true, result, "Secret de signature des webhooks"));
        } catch (error: any) {
            handleApiResponseError(error, res);
        }
    }

    async regenerateWebhookSecret(req: Request, res: Response) {
        try {
            const result = await MerchantApplicationService.regenerateWebhookSecret(String(req.params.id), buildAuditContext(req));
            res.status(200).json(createApiResponse(true, result, "Nouveau secret généré : mettez à jour votre serveur"));
        } catch (error: any) {
            handleApiResponseError(error, res);
        }
    }

    async getWorkspaceLimits(req: Request, res: Response) {
        try {
            const result = await MerchantApplicationService.getWorkspaceLimits(String(req.params.workspace_id));
            res.status(200).json(createApiResponse(true, result, "Limites du workspace"));
        } catch (error: any) {
            handleApiResponseError(error, res);
        }
    }

    async listProductionRequests(req: Request, res: Response) {
        try {
            const result = await ProductionRequestService.listPending(String(req.params.workspace_id));
            res.status(200).json(createApiResponse(true, result, "Demandes de mise en production"));
        } catch (error: any) {
            handleApiResponseError(error, res);
        }
    }

    async decideProductionRequest(req: Request, res: Response) {
        try {
            const actor = buildAuditContext(req);
            if (callerOf(req)?.account_type !== "client") throw new AppError("Vous n'êtes pas autorisé à effectuer cette opération", 403);
            const result = await ProductionRequestService.decide(
                String(req.params.requestId),
                req.params.decision === "approve",
                req.body?.comment,
                actor,
                req.headers["x-user-data"] as string,
            );
            res.status(200).json(createApiResponse(true, result, "Demande traitée"));
        } catch (error: any) {
            handleApiResponseError(error, res);
        }
    }

    // ================= ETAT DE L'APPLICATION =================

    async suspendApplication(req: Request, res: Response) {
        try {
            const actor = buildAuditContext(req);
            const { id } = req.params;
            const result = await MerchantApplicationService.suspendApplication(id as string, actor);
            res.status(200).json(createApiResponse(true, result, "Application suspendue avec succès"));
        } catch (error: any) {
            handleApiResponseError(error, res);
        }
    }

    async activateApplication(req: Request, res: Response) {
        try {
            const actor = buildAuditContext(req);
            const { id } = req.params;
            const result = await MerchantApplicationService.activateApplication(id as string, actor);
            res.status(200).json(createApiResponse(true, result, "Application activée avec succès"));
        } catch (error: any) {
            handleApiResponseError(error, res);
        }
    }

    async disableApplication(req: Request, res: Response) {
        try {
            const actor = buildAuditContext(req);
            const { id } = req.params;
            const result = await MerchantApplicationService.disableApplication(id as string, actor);
            res.status(200).json(createApiResponse(true, result, "Application désactivée avec succès"));
        } catch (error: any) {
            handleApiResponseError(error, res);
        }
    }

    // ===================== ENVIRONNEMENT =====================

    async switchToSandbox(req: Request, res: Response) {
        try {
            const actor = buildAuditContext(req);
            const { id } = req.params;
            const result = await MerchantApplicationService.switchToSandbox(id as string, actor);
            res.status(200).json(createApiResponse(true, result, "Application basculée en SANDBOX avec succès"));
        } catch (error: any) {
            handleApiResponseError(error, res);
        }
    }

    // Destiné à être appelé par le Partner Service une fois son propre workflow
    // (KYC, demande marchande) validé — ce service ne fait qu'exécuter la bascule.
    async switchToProduction(req: Request, res: Response) {
        try {
            const actor = buildAuditContext(req);
            const { id } = req.params;
            // un membre qui n'est pas propriétaire dépose une demande au lieu de basculer
            if (callerOf(req)?.account_type === "client") {
                const application = await MerchantApplicationService.getApplicationById(id as string);
                const header = req.headers["x-user-data"] as string;
                if (!(await ProductionRequestService.isOwner(application.workspace_id, actor.performed_by, header))) {
                    const request = await ProductionRequestService.create(id as string, actor);
                    res.status(202).json(createApiResponse(true, { pending_approval: true, request }, "Demande envoyée au propriétaire du workspace"));
                    return;
                }
            }

            const result = await MerchantApplicationService.switchToProduction(id as string, actor);
            res.status(200).json(createApiResponse(true, result, "Application basculée en PRODUCTION avec succès"));
        } catch (error: any) {
            handleApiResponseError(error, res);
        }
    }

    async getConfigurationStatus(req: Request, res: Response) {
        try {
            const { id } = req.params;
            const result = await MerchantApplicationService.validateApplicationConfiguration(id as string);
            res.status(200).json(createApiResponse(true, result, "Statut de configuration récupéré avec succès"));
        } catch (error: any) {
            handleApiResponseError(error, res);
        }
    }

    // ===================== CALLBACKS =====================

    async updateWebhook(req: Request, res: Response) {
        try {
            const actor = buildAuditContext(req);
            const { id } = req.params;
            const { webhook_url } = req.body;

            if (webhook_url !== null && typeof webhook_url !== "string") throw new AppError("webhook_url invalide", 400);

            const result = await MerchantApplicationService.updateWebhook(id as string, webhook_url, actor);
            res.status(200).json(createApiResponse(true, result, webhook_url ? "Webhook mis à jour avec succès" : "Webhook supprimé"));
        } catch (error: any) {
            handleApiResponseError(error, res);
        }
    }

    async updateCallback(req: Request, res: Response) {
        try {
            const actor = buildAuditContext(req);
            const { id } = req.params;
            const { callback_url } = req.body;

            if (!callback_url) throw new AppError("callback_url requis", 400);

            const result = await MerchantApplicationService.updateCallback(id as string, callback_url, actor);
            res.status(200).json(createApiResponse(true, result, "Callback mis à jour avec succès"));
        } catch (error: any) {
            handleApiResponseError(error, res);
        }
    }

    async updateRedirectUrls(req: Request, res: Response) {
        try {
            const actor = buildAuditContext(req);
            const { id } = req.params;
            const { urls } = req.body;

            if (!Array.isArray(urls)) throw new AppError("urls doit être un tableau", 400);

            const result = await MerchantApplicationService.updateRedirectUrls(id as string, urls, actor);
            res.status(200).json(createApiResponse(true, result, "URLs de redirection mises à jour avec succès"));
        } catch (error: any) {
            handleApiResponseError(error, res);
        }
    }

    // ===================== IP WHITELIST =====================

    async addWhitelistIP(req: Request, res: Response) {
        try {
            const actor = buildAuditContext(req);
            const { id } = req.params;
            const { ip_address, label } = req.body;

            const result = await MerchantApplicationService.addWhitelistIP(id as string, { ip_address, label }, actor);
            res.status(201).json(createApiResponse(true, result, "IP ajoutée à la whitelist avec succès"));
        } catch (error: any) {
            handleApiResponseError(error, res);
        }
    }

    async removeWhitelistIP(req: Request, res: Response) {
        try {
            const actor = buildAuditContext(req);
            const { id, whitelistId } = req.params;

            const result = await MerchantApplicationService.removeWhitelistIP(id as string, Number(whitelistId), actor);
            res.status(200).json(createApiResponse(true, result, "IP retirée de la whitelist avec succès"));
        } catch (error: any) {
            handleApiResponseError(error, res);
        }
    }

    async updateWhitelistIP(req: Request, res: Response) {
        try {
            const actor = buildAuditContext(req);
            const { id, whitelistId } = req.params;
            const { ip_address, label } = req.body;

            const result = await MerchantApplicationService.updateWhitelistIP(
                id as string,
                Number(whitelistId),
                { ip_address, label },
                actor
            );
            res.status(200).json(createApiResponse(true, result, "IP whitelist mise à jour avec succès"));
        } catch (error: any) {
            handleApiResponseError(error, res);
        }
    }

    async listWhitelistIPs(req: Request, res: Response) {
        try {
            const { id } = req.params;
            const result = await MerchantApplicationService.listWhitelistIPs(id as string);
            res.status(200).json(createApiResponse(true, result, "Whitelist récupérée avec succès"));
        } catch (error: any) {
            handleApiResponseError(error, res);
        }
    }

    // ===================== AUDIT =====================

    async getAuditLogs(req: Request, res: Response) {
        try {
            const { id } = req.params;
            const page = req.query.page ? Number(req.query.page) : undefined;
            const page_size = req.query.page_size ? Number(req.query.page_size) : undefined;

            const result = await MerchantApplicationService.getAuditLogs(id as string, page, page_size);
            res.status(200).json(createApiResponse(true, result, "Journal d'audit récupéré avec succès"));
        } catch (error: any) {
            handleApiResponseError(error, res);
        }
    }

    async listWebhookDeliveries(req: Request, res: Response) {
        try {
            const result = await MerchantApplicationService.listWebhookDeliveries(String(req.params.workspace_id), req.query as Record<string, unknown>);
            res.status(200).json(createApiResponse(true, result, "Historique des webhooks récupéré"));
        } catch (error: any) {
            handleApiResponseError(error, res);
        }
    }

    async getWorkspaceAuditLogs(req: Request, res: Response) {
        try {
            const q = req.query;
            const from = q.from ? new Date(String(q.from)) : undefined;
            const result = await AuditLogService.listForWorkspace(String(req.params.workspace_id), {
                application_id: q.application_id ? String(q.application_id) : undefined,
                action: q.action ? String(q.action) : undefined,
                from: from && !Number.isNaN(from.getTime()) ? from : undefined,
                page: q.page ? Number(q.page) : undefined,
                page_size: q.page_size ? Number(q.page_size) : undefined
            });
            res.status(200).json(createApiResponse(true, result, "Journal d'audit du workspace récupéré avec succès"));
        } catch (error: any) {
            handleApiResponseError(error, res);
        }
    }
}
