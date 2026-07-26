import axios from "axios";
import { AppError, generateCode } from "@app/shared";
import { validateCreateMerchantApp, validateUpdateMerchantApp, isValidUrl } from "./lib/helper";
import { prisma } from "./lib/prisma.client";
import { config } from "./config/config";
import { AuditLogService } from "./audit-log.service";
import { environment_type, status_app } from "./generated/prisma/enums";
import {
    AuditContext,
    CreateMerchantAppDTO,
    UpdateMerchantAppDTO,
    ListApplicationsQuery,
    CreateRedirectUrlDTO,
    CreateIpWhitelistDTO,
    UpdateIpWhitelistDTO
} from "./types";

export class MerchantApplicationService {

    // =====================================================
    // CRUD
    // =====================================================

    static async createApplication(dto: CreateMerchantAppDTO, actor: AuditContext, userHeader?: string) {
        validateCreateMerchantApp(dto);

        let workspaceExists;
        try {
            workspaceExists = await axios.get(
                `${config.auth_service_url}/client/workspace/${dto.workspace_id}`,
                { headers: userHeader ? { "x-user-data": userHeader } : undefined }
            );
        } catch {
            throw new AppError("Impossible de vérifier le workspace.", 503);
        }

        if (!workspaceExists.data?.data) {
            throw new AppError("Workspace introuvable.", 404);
        }

        const code = generateCode("APP-", 10);

        const application = await prisma.$transaction(async (tx) => {
            const created = await tx.merchantApplications.create({
                data: {
                    workspace_id: dto.workspace_id,
                    created_by: dto.created_by,
                    name: dto.name,
                    code,
                    description: dto.description,
                    environment: dto.environment ?? environment_type.SANDBOX,
                    status: status_app.VALIDE,
                    callback_url: dto.callback_url,
                    webhook_url: dto.webhook_url,
                    timeout_seconds: dto.timeout_seconds,
                    country_code: dto.country_code,
                    currency: dto.currency,
                    logo_url: dto.logo_url
                }
            });

            await AuditLogService.log({
                action: "APPLICATION_CREATED",
                performed_by: actor.performed_by,
                performed_type: actor.performed_type,
                application_id: created.id,
                new_values: created,
                ip_address: actor.ip_address,
                user_agent: actor.user_agent
            }, tx);

            return created;
        });

        return application;
    }

    static async updateApplication(id: string, dto: UpdateMerchantAppDTO, actor: AuditContext) {
        validateUpdateMerchantApp(dto);

        const existing = await this.getApplicationById(id);

        const updated = await prisma.$transaction(async (tx) => {
            const result = await tx.merchantApplications.update({
                where: { id },
                data: {
                    name: dto.name,
                    description: dto.description,
                    callback_url: dto.callback_url,
                    webhook_url: dto.webhook_url,
                    timeout_seconds: dto.timeout_seconds,
                    country_code: dto.country_code,
                    currency: dto.currency,
                    logo_url: dto.logo_url
                }
            });

            await AuditLogService.log({
                action: "APPLICATION_UPDATED",
                performed_by: actor.performed_by,
                performed_type: actor.performed_type,
                application_id: id,
                old_value: existing,
                new_values: result,
                ip_address: actor.ip_address,
                user_agent: actor.user_agent
            }, tx);

            return result;
        });

        return updated;
    }

    static async getApplicationById(id: string) {
        if (!id) throw new AppError("id de l'application requis", 400);

        const application = await prisma.merchantApplications.findUnique({
            where: { id },
            include: { white_list: true, redirect_ursl: true }
        });

        if (!application) throw new AppError("Application introuvable", 404);

        return application;
    }

    static async getApplicationByCode(code: string) {
        if (!code) throw new AppError("code de l'application requis", 400);

        const application = await prisma.merchantApplications.findUnique({
            where: { code },
            include: { white_list: true, redirect_ursl: true }
        });

        if (!application) throw new AppError("Application introuvable", 404);

        return application;
    }

    static async listApplications(query: ListApplicationsQuery) {
        const page = query.page && query.page > 0 ? query.page : 1;
        const page_size = query.page_size && query.page_size > 0 ? query.page_size : 20;

        const where = {
            workspace_id: query.workspace_id,
            status: query.status,
            environment: query.environment
        };

        const [items, total] = await Promise.all([
            prisma.merchantApplications.findMany({
                where,
                orderBy: { created_at: "desc" },
                skip: (page - 1) * page_size,
                take: page_size
            }),
            prisma.merchantApplications.count({ where })
        ]);

        return { items, total, page, page_size };
    }

    static async deleteApplication(id: string, actor: AuditContext) {
        const existing = await this.getApplicationById(id);

        await prisma.$transaction(async (tx) => {
            await AuditLogService.log({
                action: "APPLICATION_DELETED",
                performed_by: actor.performed_by,
                performed_type: actor.performed_type,
                application_id: id,
                old_value: existing,
                ip_address: actor.ip_address,
                user_agent: actor.user_agent
            }, tx);

            await tx.merchantApplications.delete({ where: { id } });
        });

        return { id };
    }

    // =====================================================
    // ETAT DE L'APPLICATION
    // =====================================================

    static async suspendApplication(id: string, actor: AuditContext) {
        const existing = await this.getApplicationById(id);

        if (existing.status === status_app.DISABLED) {
            throw new AppError("Une application désactivée ne peut pas être suspendue", 409);
        }
        if (existing.status === status_app.SUSPENDED) {
            throw new AppError("Application déjà suspendue", 409);
        }

        return this.changeStatus(id, status_app.SUSPENDED, "APPLICATION_SUSPENDED", existing, actor);
    }

    static async activateApplication(id: string, actor: AuditContext) {
        const existing = await this.getApplicationById(id);

        if (existing.status === status_app.DISABLED) {
            throw new AppError("Une application désactivée ne peut pas être réactivée", 409);
        }
        if (existing.status === status_app.VALIDE) {
            throw new AppError("Application déjà active", 409);
        }

        return this.changeStatus(id, status_app.VALIDE, "APPLICATION_ACTIVATED", existing, actor);
    }

    static async disableApplication(id: string, actor: AuditContext) {
        const existing = await this.getApplicationById(id);

        if (existing.status === status_app.DISABLED) {
            throw new AppError("Application déjà désactivée", 409);
        }

        return this.changeStatus(id, status_app.DISABLED, "APPLICATION_DISABLED", existing, actor);
    }

    private static async changeStatus(
        id: string,
        status: status_app,
        action: string,
        existing: { status: status_app | null },
        actor: AuditContext
    ) {
        return prisma.$transaction(async (tx) => {
            const updated = await tx.merchantApplications.update({
                where: { id },
                data: { status }
            });

            await AuditLogService.log({
                action,
                performed_by: actor.performed_by,
                performed_type: actor.performed_type,
                application_id: id,
                old_value: { status: existing.status },
                new_values: { status: updated.status },
                ip_address: actor.ip_address,
                user_agent: actor.user_agent
            }, tx);

            return updated;
        });
    }

    // =====================================================
    // ENVIRONNEMENT
    // =====================================================

    static async switchEnvironment(id: string, environment: environment_type, actor: AuditContext) {
        if (!Object.values(environment_type).includes(environment)) {
            throw new AppError("environment invalide", 400);
        }

        const existing = await this.getApplicationById(id);

        if (existing.environment === environment) {
            throw new AppError(`Application déjà en environnement ${environment}`, 409);
        }

        return prisma.$transaction(async (tx) => {
            const updated = await tx.merchantApplications.update({
                where: { id },
                data: { environment }
            });

            await AuditLogService.log({
                action: "APPLICATION_ENVIRONMENT_SWITCHED",
                performed_by: actor.performed_by,
                performed_type: actor.performed_type,
                application_id: id,
                old_value: { environment: existing.environment },
                new_values: { environment: updated.environment },
                ip_address: actor.ip_address,
                user_agent: actor.user_agent
            }, tx);

            return updated;
        });
    }

    static async requestProductionAccess(id: string, actor: AuditContext) {
        const existing = await this.getApplicationById(id);

        if (existing.status !== status_app.VALIDE) {
            throw new AppError("Seule une application active peut demander l'accès production", 409);
        }
        if (existing.environment === environment_type.PRODUCTION) {
            throw new AppError("Application déjà en production", 409);
        }

        const auditLog = await AuditLogService.log({
            action: "PRODUCTION_ACCESS_REQUESTED",
            performed_by: actor.performed_by,
            performed_type: actor.performed_type,
            application_id: id,
            old_value: { environment: existing.environment },
            ip_address: actor.ip_address,
            user_agent: actor.user_agent
        });

        return { application: existing, request: auditLog };
    }

    // =====================================================
    // CALLBACKS
    // =====================================================

    static async updateWebhook(id: string, webhook_url: string, actor: AuditContext) {
        if (!isValidUrl(webhook_url)) throw new AppError("webhook_url invalide", 400);

        const existing = await this.getApplicationById(id);

        return prisma.$transaction(async (tx) => {
            const updated = await tx.merchantApplications.update({
                where: { id },
                data: { webhook_url }
            });

            await AuditLogService.log({
                action: "APPLICATION_WEBHOOK_UPDATED",
                performed_by: actor.performed_by,
                performed_type: actor.performed_type,
                application_id: id,
                old_value: { webhook_url: existing.webhook_url },
                new_values: { webhook_url: updated.webhook_url },
                ip_address: actor.ip_address,
                user_agent: actor.user_agent
            }, tx);

            return updated;
        });
    }

    static async updateCallback(id: string, callback_url: string, actor: AuditContext) {
        if (!isValidUrl(callback_url)) throw new AppError("callback_url invalide", 400);

        const existing = await this.getApplicationById(id);

        return prisma.$transaction(async (tx) => {
            const updated = await tx.merchantApplications.update({
                where: { id },
                data: { callback_url }
            });

            await AuditLogService.log({
                action: "APPLICATION_CALLBACK_UPDATED",
                performed_by: actor.performed_by,
                performed_type: actor.performed_type,
                application_id: id,
                old_value: { callback_url: existing.callback_url },
                new_values: { callback_url: updated.callback_url },
                ip_address: actor.ip_address,
                user_agent: actor.user_agent
            }, tx);

            return updated;
        });
    }

    static async updateRedirectUrls(id: string, urls: CreateRedirectUrlDTO[], actor: AuditContext) {
        const existing = await this.getApplicationById(id);

        for (const entry of urls) {
            if (!isValidUrl(entry.url)) {
                throw new AppError(`redirect url invalide: ${entry.url}`, 400);
            }
        }

        return prisma.$transaction(async (tx) => {
            await tx.applicationRedirectUrls.deleteMany({ where: { app_id: id } });

            if (urls.length > 0) {
                await tx.applicationRedirectUrls.createMany({
                    data: urls.map((u) => ({ app_id: id, url: u.url, type: u.type }))
                });
            }

            const newUrls = await tx.applicationRedirectUrls.findMany({ where: { app_id: id } });

            await AuditLogService.log({
                action: "APPLICATION_REDIRECT_URLS_UPDATED",
                performed_by: actor.performed_by,
                performed_type: actor.performed_type,
                application_id: id,
                old_value: { redirect_urls: existing.redirect_ursl },
                new_values: { redirect_urls: newUrls },
                ip_address: actor.ip_address,
                user_agent: actor.user_agent
            }, tx);

            return newUrls;
        });
    }

    // =====================================================
    // IP WHITELIST
    // =====================================================

    static async addWhitelistIP(id: string, dto: CreateIpWhitelistDTO, actor: AuditContext) {
        if (!dto.ip_address) throw new AppError("ip_address requis", 400);

        await this.getApplicationById(id);

        return prisma.$transaction(async (tx) => {
            const created = await tx.applicationIpWhitelists.create({
                data: { app_id: id, ip_address: dto.ip_address, label: dto.label }
            });

            await AuditLogService.log({
                action: "APPLICATION_WHITELIST_IP_ADDED",
                performed_by: actor.performed_by,
                performed_type: actor.performed_type,
                application_id: id,
                new_values: created,
                ip_address: actor.ip_address,
                user_agent: actor.user_agent
            }, tx);

            return created;
        });
    }

    static async removeWhitelistIP(id: string, whitelistId: number, actor: AuditContext) {
        const existing = await this.getWhitelistEntry(id, whitelistId);

        return prisma.$transaction(async (tx) => {
            await tx.applicationIpWhitelists.delete({ where: { id: whitelistId } });

            await AuditLogService.log({
                action: "APPLICATION_WHITELIST_IP_REMOVED",
                performed_by: actor.performed_by,
                performed_type: actor.performed_type,
                application_id: id,
                old_value: existing,
                ip_address: actor.ip_address,
                user_agent: actor.user_agent
            }, tx);

            return { id: whitelistId };
        });
    }

    static async updateWhitelistIP(id: string, whitelistId: number, dto: UpdateIpWhitelistDTO, actor: AuditContext) {
        const existing = await this.getWhitelistEntry(id, whitelistId);

        return prisma.$transaction(async (tx) => {
            const updated = await tx.applicationIpWhitelists.update({
                where: { id: whitelistId },
                data: { ip_address: dto.ip_address, label: dto.label }
            });

            await AuditLogService.log({
                action: "APPLICATION_WHITELIST_IP_UPDATED",
                performed_by: actor.performed_by,
                performed_type: actor.performed_type,
                application_id: id,
                old_value: existing,
                new_values: updated,
                ip_address: actor.ip_address,
                user_agent: actor.user_agent
            }, tx);

            return updated;
        });
    }

    static async listWhitelistIPs(id: string) {
        await this.getApplicationById(id);

        return prisma.applicationIpWhitelists.findMany({
            where: { app_id: id },
            orderBy: { created_at: "desc" }
        });
    }

    private static async getWhitelistEntry(appId: string, whitelistId: number) {
        const entry = await prisma.applicationIpWhitelists.findUnique({ where: { id: whitelistId } });

        if (!entry || entry.app_id !== appId) {
            throw new AppError("Entrée whitelist introuvable pour cette application", 404);
        }

        return entry;
    }

    // =====================================================
    // AUDIT
    // =====================================================

    static async getAuditLogs(id: string, page?: number, page_size?: number) {
        await this.getApplicationById(id);

        return AuditLogService.listForApplication(id, page, page_size);
    }
}
