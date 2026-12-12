import { createApiResponse, handleApiResponseError, AppError } from "@app/shared"
import { ApiKeysService } from "./service"
import { Request, Response } from "express"
import { config } from "../config/config"
import { CreateApiKeyDTO, VerifyApiKeyDTO } from "../types"

export class ApiKeyController {
    private apiKeyService

    constructor() {
        this.apiKeyService = new ApiKeysService()
        this.createApiKeys = this.createApiKeys.bind(this)
        this.verifyApiKey = this.verifyApiKey.bind(this)
        this.generatePaymentToken = this.generatePaymentToken.bind(this)
        this.revokeApiKey = this.revokeApiKey.bind(this)
        this.deleteApiKey = this.deleteApiKey.bind(this)
        this.getApiKeysFromApp=this.getApiKeysFromApp.bind(this)
        this.deleteApiKeysFromApp=this.deleteApiKeysFromApp.bind(this)
    }

    /** Sans utilisateur (appel inter-services) ou pour un administrateur, aucun filtrage. */
    private clientId(req: Request): string | null {
        const user = req.user as { account_id?: string; account_type?: string } | undefined
        return user?.account_type === "client" ? user.account_id ?? null : null
    }

    private activeWorkspace(req: Request): string | null {
        return (req.user as { workspace_id?: string | null } | undefined)?.workspace_id ?? null
    }

    async createApiKeys(req: Request, res: Response) {
        try {
            const { application_id, environnement, credentials_name, expires_in_days } = req.body

            const dto: CreateApiKeyDTO = { application_id, environnement, credentials_name, expires_in_days }

            const account_id = this.clientId(req)
            if (account_id) await this.apiKeyService.assertApplicationAccess(application_id, account_id, this.activeWorkspace(req))

            const result = await this.apiKeyService.createApiKey(dto)

            res.status(201).json(createApiResponse(true, result, "API Key généré avec succès"))
        } catch (error: any) {
            handleApiResponseError(error, res)
        }
    }

    async verifyApiKey(req: Request, res: Response) {
        try {
            const { key, secret } = req.body

            const dto: VerifyApiKeyDTO = { key, secret }

            const result = await this.apiKeyService.verifyApiKey(dto)

            res.status(200).json(createApiResponse(true, result, "Clé API vérifiée avec succès"))
        } catch (error: any) {
            handleApiResponseError(error, res)
        }
    }

    /**
     * Génère le token d'accès à l'API de paiement à partir d'une clé API (key + secret).
     * Route publique appelée par le serveur du marchand ; /api-keys/verify reste disponible.
     */
    async generatePaymentToken(req: Request, res: Response) {
        try {
            const { key, secret } = req.body ?? {}

            const dto: VerifyApiKeyDTO = { key, secret }

            const fromConsole = req.headers["x-lupetopay-console"] === "sandbox"
            const result = await this.apiKeyService.verifyApiKey(dto, { fromConsole })

            res.status(200).json(createApiResponse(true, result, "Token de paiement généré avec succès"))
        } catch (error: any) {
            handleApiResponseError(error, res)
        }
    }

    async revokeApiKey(req: Request, res: Response) {
        try {
            const { id } = req.params

            const account_id = this.clientId(req)
            if (account_id) await this.apiKeyService.assertApiKeyAccess(id as string, account_id, this.activeWorkspace(req))

            const result = await this.apiKeyService.revokeApiKey(id as string)

            res.status(200).json(createApiResponse(true, result, "Clé API révoquée avec succès"))
        } catch (error: any) {
            handleApiResponseError(error, res)
        }
    }

    async deleteApiKey(req: Request, res: Response) {
        try {
            const { id } = req.params

            const account_id = this.clientId(req)
            if (account_id) await this.apiKeyService.assertApiKeyAccess(id as string, account_id, this.activeWorkspace(req))

            const result = await this.apiKeyService.deleteApiKey(id as string)

            res.status(200).json(createApiResponse(true, result, "Clé API supprimée avec succès"))
        } catch (error: any) {
            handleApiResponseError(error, res)
        }
    }

    /**
     * Route interne : uniquement appelable par un service porteur du secret
     * partage, jamais depuis le navigateur.
     */
    async deleteApiKeysFromApp(req: Request, res: Response) {
        try {
            if (req.headers["x-service-secret"] !== config.internal_service_secret) {
                throw new AppError("Appel interne non autorise", 403)
            }

            const { application_id } = req.params

            const result = await this.apiKeyService.deleteApiKeysFromApp(application_id as string)

            res.status(200).json(createApiResponse(true, result, "Cles API de l'application supprimees"))
        } catch (error: any) {
            handleApiResponseError(error, res)
        }
    }

    async getApiKeysFromApp(req: Request, res: Response) {
        try {
            const { application_id } = req.params

            const account_id = this.clientId(req)
            if (account_id) await this.apiKeyService.assertApplicationAccess(application_id as string, account_id, this.activeWorkspace(req))

            const result = await this.apiKeyService.findAPiKeysFromApp(application_id as string)

            res.status(200).json(createApiResponse(true, result, "Clés API récupérées avec succès"))
        } catch (error: any) {
            console.log(error);
            
            handleApiResponseError(error, res)
        }
    }
}

export const apiKeyController = new ApiKeyController()
