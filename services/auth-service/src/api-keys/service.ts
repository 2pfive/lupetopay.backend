import crypto from "crypto"
import argon2, { argon2id } from "argon2"
import { environment_type } from "../generated/prisma/enums"
import { AppError } from "@app/shared"
import axios from "axios"
import { config } from "../config/config"
import { prisma } from "../lib/prisma.client"
import { generateApiKeyToken } from "../lib/jsonwebtoken"
import { CreateApiKeyDTO, VerifyApiKeyDTO } from "../types"

/**
 * @author Isaac AKEBE
 * @version 0.0.0
 */

const API_KEY_STATUS = {
    ACTIVE: "ACTIVE",
    REVOKED: "REVOKED"
} as const

export class ApiKeysService {

    public static readonly API_PREFIX: Record<environment_type, string> = {
        SANDBOX: "LPSDX",
        PRODUCTION: "LPPRD"
    }

    private generateRandomToken(environnement?: environment_type): string {
        const prefix = ApiKeysService.API_PREFIX[environnement ?? environment_type.SANDBOX]
        return `${prefix}-${crypto.randomBytes(32).toString("base64url")}`
    }

    private async generateSecret(environnement?: environment_type) {
        const secret = this.generateRandomToken(environnement)

        const hash = await argon2.hash(secret, {
            type: argon2id
        })

        return {
            secret,
            hash
        }
    }

    private async ensureApplicationExists(application_id: string) {
        if (!application_id) throw new AppError('application_id requis', 400)

        let response
        try {
            response = await axios.get(`${config.app_service_url}/${application_id}`, {
                headers: {
                    "x-service-secret": config.internal_service_secret
                }
            })
        } catch (error: any) {
            if (error.response?.status === 404) {
                throw new AppError("application marchande introuvable", 404)
            }
            throw new AppError("Impossible de vérifier l'application.", 503)
        }

        if (!response.data?.data) throw new AppError("application marchande introuvable", 404)

        return response.data.data
    }

    private async ensureProductionEligible(workspace_id: string) {
        let eligibility
        try {
            eligibility = await axios.get(
                `${config.partner_service_url}/workspace/${workspace_id}/verify/status`
            )
        } catch (error: any) {
            if (error.response?.status === 404) {
                throw new AppError("Aucun dossier KYC pour ce workspace : impossible de génerer une api key en production.", 409)
            }
            throw new AppError("Impossible de vérifier l'éligibilité du workspace auprès du Partner Service.", 503)
        }

        if (!eligibility.data?.data?.eligible) {
            throw new AppError("Le workspace n'est pas encore éligible pour la production (KYC ou demande marchande non validés).", 409)
        }
    }

    /** Un marchand n'agit que sur les clés des applications de son workspace. */
    public async assertApplicationAccess(application_id: string, account_id: string, active_workspace_id?: string | null) {
        const application = await this.ensureApplicationExists(application_id)

        const workspace = await prisma.workspace.findUnique({
            where: { id: application.workspace_id },
            select: { owner_id: true, members: { where: { account_id }, select: { account_id: true } } }
        })

        if (!workspace || (workspace.owner_id !== account_id && workspace.members.length === 0)) {
            throw new AppError("Vous n'êtes pas autorisé à effectuer cette opération", 403)
        }
        // les droits du jeton sont ceux du workspace actif uniquement
        if (active_workspace_id?.toLowerCase() !== String(application.workspace_id).toLowerCase()) {
            throw new AppError("Cette ressource appartient à un autre de vos workspaces : sélectionnez-le d'abord", 403)
        }
    }

    public async assertApiKeyAccess(id: string, account_id: string, active_workspace_id?: string | null) {
        const apiKey = await this.findApiKeyOrThrow(id)
        await this.assertApplicationAccess(apiKey.application_id, account_id, active_workspace_id)
    }

    private async findApiKeyOrThrow(id: string) {
        if (!id) throw new AppError('id requis', 400)

        const apiKey = await prisma.apiKey.findUnique({ where: { id } })
        if (!apiKey) throw new AppError("Clé API introuvable", 404)

        return apiKey
    }

    private computeExpiryDate(expires_in_days?: number): Date | undefined {
        if (!expires_in_days || expires_in_days <= 0) return undefined
        return new Date(Date.now() + expires_in_days * 24 * 60 * 60 * 1000)
    }

    public async createApiKey(dto: CreateApiKeyDTO) {
        const { application_id, environnement, credentials_name, expires_in_days } = dto

        const application = await this.ensureApplicationExists(application_id)

        if (environnement === environment_type.PRODUCTION) {
            await this.ensureProductionEligible(application.workspace_id)
        }

        const environment = environnement ?? environment_type.SANDBOX
        const public_key = this.generateRandomToken(environment)
        const { secret, hash } = await this.generateSecret(environment)
        const prefix = ApiKeysService.API_PREFIX[environment]
        const expires_at = this.computeExpiryDate(expires_in_days)

        let created
        let revoked_keys = 0
        try {
            // Une seule clé de production active par application : la nouvelle révoque les
            // précédentes dans la même transaction.
            created = await prisma.$transaction(async (tx) => {
                if (environment === environment_type.PRODUCTION) {
                    const { count } = await tx.apiKey.updateMany({
                        where: { application_id, environment, status: API_KEY_STATUS.ACTIVE },
                        data: { status: API_KEY_STATUS.REVOKED, revoked_at: new Date() }
                    })
                    revoked_keys = count
                }

                return tx.apiKey.create({
                    data: {
                        application_id,
                        key: public_key,
                        secret_hash: hash,
                        status: API_KEY_STATUS.ACTIVE,
                        environment,
                        prefix,
                        credential_name: credentials_name,
                        expires_at
                    }
                })
            })
        } catch (error: any) {
            if (error.code === "P2002") {
                throw new AppError("Collision détectée sur la clé générée, veuillez réessayer.", 409)
            }
            throw error
        }

        const token = await generateApiKeyToken({
            api_key_id: created.id,
            application_id: created.application_id,
            environment: created.environment,
            prefix: created.prefix
        })

        return {
            id: created.id,
            public_key,
            secret,
            prefix: created.prefix,
            environment: created.environment,
            credential_name: created.credential_name,
            expires_at: created.expires_at,
            revoked_keys,
            token
        }
    }

    /**
     * `fromConsole` : appel venu de la console sandbox du dashboard. Une clé de production y est refusée
     * avant même la vérification du secret : un secret de production ne doit jamais être saisi dans un navigateur.
     */
    public async verifyApiKey(dto: VerifyApiKeyDTO, options: { fromConsole?: boolean } = {}) {
        const { key, secret } = dto

        if (!key || !secret) throw new AppError("key et secret requis", 400)

        const apiKey = await prisma.apiKey.findUnique({ where: { key } })
        if (!apiKey) throw new AppError("Clé API invalide", 401)

        if (options.fromConsole && apiKey.environment === environment_type.PRODUCTION) {
            throw new AppError("La console sandbox n'accepte pas les clés de production. Utilisez une clé Sandbox (LPSDX-…).", 403, "CONSOLE_PRODUCTION_FORBIDDEN")
        }

        if (apiKey.status === API_KEY_STATUS.REVOKED) {
            throw new AppError("Clé API révoquée", 401)
        }

        if (apiKey.expires_at && apiKey.expires_at < new Date()) {
            throw new AppError("Clé API expirée", 401)
        }

        const validSecret = await argon2.verify(apiKey.secret_hash, secret)
        if (!validSecret) throw new AppError("Clé API invalide", 401)

        // Le secret est bon : on peut dire pourquoi le token est refusé. Aucune clé n'obtient de token
        // si son application est suspendue ou désactivée, si son workspace est bloqué, ou si une clé
        // de production vise une application repassée en sandbox. Échec fermé : si l'état de
        // l'application ne peut pas être lu, aucun token n'est délivré (ensureApplicationExists lève 503).
        await this.assertApplicationUsable(apiKey.application_id, apiKey.environment)

        await prisma.apiKey.update({
            where: { id: apiKey.id },
            data: { last_usage: new Date() }
        })

        const token = await generateApiKeyToken({
            api_key_id: apiKey.id,
            application_id: apiKey.application_id,
            environment: apiKey.environment,
            prefix: apiKey.prefix
        })

        return { token }
    }

    private async assertApplicationUsable(application_id: string, environment: environment_type) {
        const application = await this.ensureApplicationExists(application_id)

        if (application.status && application.status !== "VALIDE") {
            throw new AppError(
                application.status === "SUSPENDED"
                    ? "Application suspendue : aucun token ne peut être délivré. Réactivez l'application dans le dashboard."
                    : "Application désactivée : aucun token ne peut être délivré.",
                403,
                "APPLICATION_DISABLED"
            )
        }

        if (environment === environment_type.PRODUCTION && application.environment !== "PRODUCTION") {
            throw new AppError("Cette clé de production vise une application qui n'est pas en production.", 403, "APPLICATION_NOT_IN_PRODUCTION")
        }

        const workspace = await prisma.workspace.findUnique({ where: { id: application.workspace_id }, select: { status: true } })
        if (workspace && workspace.status !== "ACTIVE") {
            throw new AppError("Workspace suspendu : aucun token ne peut être délivré. Contactez le support LupétoPay.", 403, "WORKSPACE_SUSPENDED")
        }
    }

    public async revokeApiKey(id: string) {
        const apiKey = await this.findApiKeyOrThrow(id)

        if (apiKey.status === API_KEY_STATUS.REVOKED) {
            throw new AppError("Clé API déjà révoquée", 409)
        }

        return prisma.apiKey.update({
            where: { id },
            data: {
                status: API_KEY_STATUS.REVOKED,
                revoked_at: new Date()
            }
        })
    }

    public async deleteApiKey(id: string) {
        const apiKey = await this.findApiKeyOrThrow(id)
        const expire_at = apiKey.expires_at ? new Date(apiKey.expires_at) : new Date()

        if (apiKey.status == API_KEY_STATUS.REVOKED || expire_at < new Date()) {
            return prisma.apiKey.delete({ where: { id } })
        }

        throw new AppError("Impossible de supprimer une API active", 400)
    }

    /**
     * Suppression definitive de toutes les cles d'une application.
     * Reserve a la purge d'application (app-merchant-service) : contrairement
     * a deleteApiKey, ne refuse pas les cles actives puisque l'application
     * elle-meme disparait.
     */
    public async deleteApiKeysFromApp(application_id: string) {
        if (!application_id) throw new AppError("application_id requis", 400)

        const { count } = await prisma.apiKey.deleteMany({
            where: { application_id }
        })

        return { deleted: count }
    }

    public async findAPiKeysFromApp(application_id: string) {
        if (!application_id) throw new AppError("application_id requis", 400)
        const apiKeys = await prisma.apiKey.findMany({
            where: {
                application_id
            },
            omit:{
                secret_hash:true,
                prefix:true,
                application_id:true
            }
        })

       return apiKeys
    }
}
