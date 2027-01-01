import axios from "axios";
import crypto from "crypto";
import { AppError, generateCode, parseWhitelistEntry } from "@app/shared";
import { validateCreateMerchantApp, validateUpdateMerchantApp, isValidUrl } from "./lib/helper";
import { prisma } from "./lib/prisma.client";
import { config } from "./config/config";
import { AuditLogService } from "./audit-log.service";
import {
    assertProductionSlot, assertRangesAllowed, assertWhitelistCount, countProductionApps,
    fetchEligibility, lockWorkspace, requireLimits, type MerchantLimits
} from "./merchant-limits";
import { environment_type, status_app } from "./generated/prisma/enums";
import { Prisma } from "./generated/prisma/client";
import {
    AuditContext,
    CreateMerchantAppDTO,
    UpdateMerchantAppDTO,
    ListApplicationsQuery,
    CreateRedirectUrlDTO,
    CreateIpWhitelistDTO,
    UpdateIpWhitelistDTO,
    ApplicationConfigurationStatus
} from "./types";

const MAX_REDIRECT_URLS = 5;
/** Plafond technique, en sandbox ; en production, la limite est celle accordée au marchand. */
const MAX_WHITELIST_ENTRIES = 50;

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

        const code = await this.generateUniqueCode();

        const application = await prisma.$transaction(async (tx) => {
            const created = await tx.merchantApplications.create({
                data: {
                    workspace_id: dto.workspace_id,
                    created_by: dto.created_by,
                    name: dto.name,
                    code,
                    description: dto.description,
                    environment: environment_type.SANDBOX, // sandbox par défaut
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

    private static async generateUniqueCode(): Promise<string> {
        for (let attempt = 0; attempt < 5; attempt++) {
            const code = generateCode("APP-", 10);
            const existing = await prisma.merchantApplications.findUnique({ where: { code }, select: { id: true } });
            if (!existing) return code;
        }
        throw new AppError("Impossible de générer un code d'application unique, réessayez", 500);
    }

    private static buildUpdateData(dto: UpdateMerchantAppDTO): Prisma.MerchantApplicationsUpdateInput {
        const data: Prisma.MerchantApplicationsUpdateInput = {};

        if (dto.name !== undefined) data.name = dto.name;
        if (dto.description !== undefined) data.description = dto.description;
        if (dto.callback_url !== undefined) data.callback_url = dto.callback_url;
        if (dto.webhook_url !== undefined) data.webhook_url = dto.webhook_url;
        if (dto.timeout_seconds !== undefined) data.timeout_seconds = dto.timeout_seconds;
        if (dto.country_code !== undefined) data.country_code = dto.country_code;
        if (dto.currency !== undefined) data.currency = dto.currency;
        if (dto.logo_url !== undefined) data.logo_url = dto.logo_url;

        return data;
    }

    static async updateApplication(id: string, dto: UpdateMerchantAppDTO, actor: AuditContext) {
        validateUpdateMerchantApp(dto);

        const existing = await this.getApplicationById(id);

        const updated = await prisma.$transaction(async (tx) => {
            const result = await tx.merchantApplications.update({
                where: { id },
                data: this.buildUpdateData(dto)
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
            include: { white_list: true, redirect_ursl: true, audit_logs: true }
        });

        if (!application) throw new AppError("Application introuvable", 404);
        const response = await axios.get(`${config.auth_service_url}/api-keys/app/${application.id}`)
        const apiKeys = response.data.data ?? []
        return {
            ...application,
            apiKeys
        };
    }

    static async getApplicationByCode(code: string) {
        if (!code) throw new AppError("code de l'application requis", 400);

        const application = await prisma.merchantApplications.findUnique({
            where: { code },
            include: { white_list: true, redirect_ursl: true }
        });

        if (!application) throw new AppError("Application introuvable", 404);
        const response = await axios.get(`${config.auth_service_url}/api-keys/app/${application.id}`)
        const apiKeys = response.data.data ?? []
        return {
            ...application,
            apiKeys
        };
    }

    private static buildListWhere(query: ListApplicationsQuery): Prisma.MerchantApplicationsWhereInput {
        const where: Prisma.MerchantApplicationsWhereInput = {};


        if (query.workspace_id) where.workspace_id = query.workspace_id;
        if (query.status) where.status = query.status;
        if (query.environment) where.environment = query.environment;
        if (query.created_by) where.created_by = query.created_by;
        if (query.name) where.name = { contains: query.name, mode: "insensitive" };
        if (query.code) where.code = { contains: query.code, mode: "insensitive" };
        if (query.created_from || query.created_to) {
            where.created_at = {
                ...(query.created_from && { gte: query.created_from }),
                ...(query.created_to && { lte: query.created_to })
            };
        }

        console.log("where", where);
        return where;
    }

    static async listApplications(query: ListApplicationsQuery) {
        const page = query.page && query.page > 0 ? query.page : 1;
        const page_size = query.page_size && query.page_size > 0 ? query.page_size : 20;

        const where = this.buildListWhere(query);

        const [items, total] = await Promise.all([
            prisma.merchantApplications.findMany({
                where,
                orderBy: { created_at: "desc" },
                skip: (page - 1) * page_size,
                take: page_size,
                include: {
                    redirect_ursl: true,
                    white_list: true
                }
            }),
            prisma.merchantApplications.count({ where })
        ]);

        const enriched = await Promise.allSettled(items.map(async item => {
            const response = await axios.get(`${config.auth_service_url}/api-keys/app/${item.id}`)
            const apiKeys = response.data.data ?? []

            return { ...item, apiKeys }
        }))
        const formatted = enriched.map((i: any) => i.value)
        return { items: formatted, total, page, page_size };
    }

    static async deleteApplication(id: string, actor: AuditContext) {
        const existing = await this.getApplicationById(id);

        if (existing.status === status_app.DISABLED) {
            throw new AppError("Application déjà supprimée", 409);
        }

        // Suppression logique uniquement : le statut DISABLED est terminal,
        // la purge physique relève d'une tâche dédiée hors de ce service.
        return this.changeStatus(id, status_app.DISABLED, "APPLICATION_DELETED", existing, actor);
    }

    /**
     * Suppression definitive de l'application et de tout ce qui en depend.
     *
     * Contrairement a deleteApplication (suppression logique, statut DISABLED),
     * cette operation efface physiquement la ligne : les URLs de redirection et
     * la whitelist suivent par cascade Prisma, les logs d'audit sont detaches
     * (onDelete: SetNull). Les cles API vivent dans l'auth-service et sont
     * supprimees par un appel dedie avant la suppression locale.
     *
     * Utilisee lorsqu'une creation d'application est annulee.
     */
    static async purgeApplication(id: string, actor: AuditContext, onlyOwnDraft = false) {
        const existing = await prisma.merchantApplications.findUnique({
            where: { id }
        });

        if (!existing) throw new AppError("Application introuvable", 404);

        if (onlyOwnDraft) {
            const isRecent = Date.now() - (existing.created_at?.getTime() ?? 0) < 60 * 60 * 1000;
            if (existing.created_by !== actor.performed_by || !isRecent || existing.environment !== environment_type.SANDBOX) {
                throw new AppError("Vous n'êtes pas autorisé à effectuer cette opération", 403);
            }
        }

        try {
            await axios.delete(`${config.auth_service_url}/api-keys/app/${id}`, {
                headers: {
                    "x-service-secret": config.internal_service_secret
                }
            });
        } catch (error: any) {
            throw new AppError(
                "Impossible de supprimer les cles API de l'application : suppression annulee.",
                503
            );
        }

        // Trace ecrite avant la suppression ; le lien vers l'application
        // passe a null au moment du delete.
        await AuditLogService.log({
            action: "APPLICATION_PURGED",
            performed_by: actor.performed_by,
            performed_type: actor.performed_type,
            application_id: id,
            old_value: existing,
            ip_address: actor.ip_address,
            user_agent: actor.user_agent
        });

        await prisma.merchantApplications.delete({ where: { id } });

        return { id, purged: true };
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
        // la désactivation est définitive : en production elle passe par le processus de suppression
        if (existing.environment === environment_type.PRODUCTION) {
            throw new AppError("Une application en production ne peut pas être désactivée directement : utilisez la suppression", 409);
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

    private static async switchEnvironment(id: string, environment: environment_type, action: string, existing: { environment: environment_type | null }, actor: AuditContext, guard?: (tx: Prisma.TransactionClient) => Promise<void>) {
        return prisma.$transaction(async (tx) => {
            await guard?.(tx);

            const updated = await tx.merchantApplications.update({
                where: { id },
                data: { environment }
            });

            await AuditLogService.log({
                action,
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

    // Bascule vers SANDBOX : librement accessible, aucune condition métier.
    static async switchToSandbox(id: string, actor: AuditContext) {
        const existing = await this.getApplicationById(id);

        if (existing.environment === environment_type.SANDBOX) {
            throw new AppError("Application déjà en environnement SANDBOX", 409);
        }

        return this.switchEnvironment(id, environment_type.SANDBOX, "APPLICATION_ENVIRONMENT_SWITCHED_SANDBOX", existing, actor);
    }

    // Bascule vers PRODUCTION : la décision d'autoriser la production (KYC, demande
    // marchande validée, etc.) appartient au Partner Service, sur le workspace
    // propriétaire de l'application (pas sur un client isolé). Ce service exécute
    // le changement une fois cette éligibilité confirmée et la config technique complète.
    static async switchToProduction(id: string, actor: AuditContext) {
        const { application, limits } = await this.assertCanSwitchToProduction(id);

        // contrôles refaits sous verrou : deux bascules simultanées ne peuvent pas prendre la même place
        return this.switchEnvironment(id, environment_type.PRODUCTION, "APPLICATION_ENVIRONMENT_SWITCHED_PRODUCTION", application, actor, async (tx) => {
            await lockWorkspace(tx, application.workspace_id);
            const current = await tx.merchantApplications.findUnique({ where: { id }, include: { white_list: true } });
            if (!current || current.environment === environment_type.PRODUCTION || current.status !== status_app.VALIDE) {
                throw new AppError("L'application a changé entre-temps, rechargez la page", 409);
            }
            this.assertWithinLimits(current.white_list, await countProductionApps(tx, application.workspace_id), limits);
        });
    }

    private static assertWithinLimits(whitelist: { ip_address: string }[], productionApps: number, limits: MerchantLimits) {
        assertProductionSlot(productionApps, limits);
        assertWhitelistCount(whitelist.length, limits);
        assertRangesAllowed(whitelist.map((entry) => entry.ip_address), limits);
    }

    /** Limites du workspace et places occupées ; `limits` est null tant que la production ne lui est pas ouverte. */
    static async getWorkspaceLimits(workspaceId: string) {
        const [eligibility, used] = await Promise.all([fetchEligibility(workspaceId), countProductionApps(prisma, workspaceId)]);
        return { production_apps_used: used, limits: eligibility?.limits ?? null };
    }

    /** Conditions du passage en production ; renvoie l'application et les limites du workspace si elles sont réunies. */
    static async assertCanSwitchToProduction(id: string) {
        const existing = await this.getApplicationById(id);

        if (existing.environment === environment_type.PRODUCTION) {
            throw new AppError("Application déjà en environnement PRODUCTION", 409);
        }
        if (existing.status !== status_app.VALIDE) {
            throw new AppError("Seule une application active peut basculer en production", 409);
        }

        const configuration = this.evaluateConfiguration(existing);
        if (!configuration.ready) {
            throw new AppError(`Configuration incomplète pour la production: ${configuration.errors.join(", ")}`, 409);
        }

        const limits = await requireLimits(existing.workspace_id);
        this.assertWithinLimits(existing.white_list, await countProductionApps(prisma, existing.workspace_id), limits);

        return { application: existing, limits };
    }

    private static evaluateConfiguration(app: {
        white_list: { ip_address: string }[];
    }): ApplicationConfigurationStatus {
        const errors: string[] = [];

        // Webhook, callback et redirect URLs sont optionnelles : elles ne bloquent pas la production.
        if (app.white_list.length === 0) errors.push("Aucune IP whitelist");

        return { ready: errors.length === 0, errors };
    }

    // Vérifie qu'une application est prête pour la production, sans effectuer le
    // changement. Destiné à être appelé par le Partner Service avant d'autoriser
    // la bascule (switchToProduction) au terme de son propre workflow métier (KYC, etc.).
    static async validateApplicationConfiguration(id: string): Promise<ApplicationConfigurationStatus> {
        const existing = await this.getApplicationById(id);
        return this.evaluateConfiguration(existing);
    }

    // =====================================================
    // CALLBACKS
    // =====================================================

    /**
     * Historique des webhooks du workspace : les envois sont tenus par le notification-service, qui ne connaît
     * que les applications ; on lui transmet donc uniquement celles du workspace (ou celle demandée, si elle en fait partie).
     */
    static async listWebhookDeliveries(workspaceId: string, query: Record<string, unknown>) {
        const apps = await prisma.merchantApplications.findMany({ where: { workspace_id: workspaceId }, select: { id: true } });
        let ids = apps.map((app) => app.id);
        if (typeof query.application_id === "string" && query.application_id) {
            ids = ids.filter((id) => id === query.application_id);
        }

        const params: Record<string, string> = { application_ids: ids.join(",") };
        for (const key of ["status", "from", "page", "page_size"]) {
            if (typeof query[key] === "string" && query[key]) params[key] = query[key] as string;
        }

        try {
            const response = await axios.get(`${config.notification_service_url}/internal/webhook-deliveries`, {
                params, timeout: 10_000, headers: { "x-service-secret": config.internal_service_secret },
            });
            return response.data?.data;
        } catch (error: any) {
            if (error.response?.status === 400) throw new AppError(error.response.data?.message || "Filtre invalide", 400);
            throw new AppError("Historique des webhooks momentanément indisponible", 503, "SERVICE_UNAVAILABLE");
        }
    }

    /** `webhook_url` vide : le webhook est supprimé (plus aucun envoi). */
    static async updateWebhook(id: string, rawUrl: string | null, actor: AuditContext) {
        const existing = await this.getApplicationById(id);

        const webhook_url = rawUrl?.trim() ? rawUrl.trim() : null;
        if (webhook_url) {
            if (!isValidUrl(webhook_url)) throw new AppError("webhook_url invalide", 400);
            // refus dès l'enregistrement plutôt qu'à l'envoi : en production, un webhook en clair n'est jamais appelé
            if (existing.environment === "PRODUCTION" && new URL(webhook_url).protocol !== "https:") {
                throw new AppError("En production, l'URL du webhook doit être en https", 400, "WEBHOOK_HTTPS_REQUIRED");
            }
        }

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

        if (urls.length > MAX_REDIRECT_URLS) {
            throw new AppError(`Maximum ${MAX_REDIRECT_URLS} redirect URLs autorisées`, 400);
        }

        const seen = new Set<string>();
        for (const entry of urls) {
            if (!isValidUrl(entry.url)) {
                throw new AppError(`redirect url invalide: ${entry.url}`, 400);
            }
            if (!entry.url.toLowerCase().startsWith("https://")) {
                throw new AppError(`redirect url doit être en https: ${entry.url}`, 400);
            }
            if (seen.has(entry.url)) {
                throw new AppError(`redirect url en double: ${entry.url}`, 400);
            }
            seen.add(entry.url);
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
    // SECRET DE SIGNATURE DES WEBHOOKS
    // =====================================================

    private static newWebhookSecret() {
        return `whsec_${crypto.randomBytes(32).toString("base64url")}`;
    }

    /** Secret de l'application, créé à la première demande (par le marchand ou par le payment-service). */
    static async getWebhookSecret(id: string) {
        await this.getApplicationById(id);
        const existing = await prisma.applicationWebhookSecret.findUnique({ where: { app_id: id } });
        if (existing) return { secret: existing.secret, created_at: existing.created_at, rotated_at: existing.rotated_at };

        const created = await prisma.applicationWebhookSecret.upsert({
            where: { app_id: id },
            create: { app_id: id, secret: this.newWebhookSecret() },
            update: {},
        });
        return { secret: created.secret, created_at: created.created_at, rotated_at: created.rotated_at };
    }

    /** Nouveau secret : l'ancien cesse de signer immédiatement, le marchand doit mettre à jour son serveur. */
    static async regenerateWebhookSecret(id: string, actor: AuditContext) {
        await this.getApplicationById(id);
        const now = new Date();
        const saved = await prisma.applicationWebhookSecret.upsert({
            where: { app_id: id },
            create: { app_id: id, secret: this.newWebhookSecret(), rotated_at: now },
            update: { secret: this.newWebhookSecret(), rotated_at: now },
        });

        await AuditLogService.log({
            action: "APPLICATION_WEBHOOK_SECRET_ROTATED",
            performed_by: actor.performed_by,
            performed_type: actor.performed_type,
            application_id: id,
            ip_address: actor.ip_address,
            user_agent: actor.user_agent
        });

        return { secret: saved.secret, created_at: saved.created_at, rotated_at: saved.rotated_at };
    }

    // =====================================================
    // IP WHITELIST
    // =====================================================

    static async addWhitelistIP(id: string, dto: CreateIpWhitelistDTO, actor: AuditContext) {
        const ip_address = this.validateWhitelistEntry(dto.ip_address);
        const label = this.validateWhitelistLabel(dto.label);

        const application = await this.getApplicationById(id);
        const limits = await this.whitelistLimits(application);
        if (limits) assertRangesAllowed([ip_address], limits);

        const duplicate = await prisma.applicationIpWhitelists.findFirst({
            where: { app_id: id, ip_address }
        });
        if (duplicate) throw new AppError("Cette IP est déjà dans la whitelist", 409);

        return prisma.$transaction(async (tx) => {
            await this.lockWhitelist(tx, application);
            const count = await tx.applicationIpWhitelists.count({ where: { app_id: id } });
            if (limits) assertWhitelistCount(count + 1, limits);
            else if (count >= MAX_WHITELIST_ENTRIES) {
                throw new AppError(`Limite de ${MAX_WHITELIST_ENTRIES} adresses atteinte : utilisez une plage CIDR`, 400);
            }

            const created = await tx.applicationIpWhitelists.create({
                data: { app_id: id, ip_address, label }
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

        const ip_address = dto.ip_address === undefined ? undefined : this.validateWhitelistEntry(dto.ip_address);
        const label = dto.label === undefined ? undefined : this.validateWhitelistLabel(dto.label);

        const application = await this.getApplicationById(id);
        if (ip_address && ip_address !== existing.ip_address) {
            const limits = await this.whitelistLimits(application);
            if (limits) assertRangesAllowed([ip_address], limits);

            const duplicate = await prisma.applicationIpWhitelists.findFirst({
                where: { app_id: id, ip_address, NOT: { id: whitelistId } }
            });
            if (duplicate) throw new AppError("Cette IP est déjà dans la whitelist", 409);
        }

        return prisma.$transaction(async (tx) => {
            await this.lockWhitelist(tx, application);
            const updated = await tx.applicationIpWhitelists.update({
                where: { id: whitelistId },
                data: { ip_address, label }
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

    /** Limites applicables à la whitelist : en production seulement, null en sandbox. */
    private static async whitelistLimits(app: { environment: environment_type | null; workspace_id: string }) {
        return app.environment === environment_type.PRODUCTION ? requireLimits(app.workspace_id) : null;
    }

    /** Verrou partagé avec la bascule : l'application ne peut pas passer en production pendant qu'on modifie sa whitelist. */
    private static async lockWhitelist(
        tx: Prisma.TransactionClient,
        app: { id: string; environment: environment_type | null; workspace_id: string }
    ) {
        await lockWorkspace(tx, app.workspace_id);
        const current = await tx.merchantApplications.findUnique({ where: { id: app.id }, select: { environment: true } });
        if (current?.environment !== app.environment) {
            throw new AppError("L'application a changé d'environnement entre-temps, réessayez", 409);
        }
    }

    private static validateWhitelistEntry(raw: unknown): string {
        try {
            return parseWhitelistEntry(String(raw ?? "")).value;
        } catch (error: any) {
            throw new AppError(error.message, 400);
        }
    }

    private static validateWhitelistLabel(raw: unknown): string | undefined {
        if (raw === undefined || raw === null) return undefined;
        const label = String(raw).trim();
        if (label.length > 50) throw new AppError("Le libellé ne doit pas dépasser 50 caractères", 400);
        return label || undefined;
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
