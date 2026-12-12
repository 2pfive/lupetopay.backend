import axios from "axios";
import { AppError } from "@app/shared";
import { config } from "../config/config";

export interface MerchantApplication {
    id: string;
    workspace_id: string;
    name: string;
    code: string;
    environment: "SANDBOX" | "PRODUCTION" | null;
    status: "VALIDE" | "SUSPENDED" | "DISABLED" | null;
    currency: string | null;
    country_code: string | null;
    webhook_url: string | null;
    callback_url: string | null;
    white_list?: { ip_address: string }[];
}

/** Cache court : évite un appel à chaque paiement sans masquer longtemps une suspension (10 s au plus). */
const CACHE_TTL_MS = 10_000;
const cache = new Map<string, { value: MerchantApplication; expires_at: number; fetched_at: number }>();

/** Relecture forcée au plus une fois par intervalle et par application : un appel refusé ne doit pas saturer l'app-merchant-service. */
const MIN_REFRESH_INTERVAL_MS = 3_000;

export const MerchantAppClient = {
    /**
     * `refresh` : ignore le cache pour relire l'application (ex. une IP vient d'être ajoutée à la
     * whitelist). Limité par MIN_REFRESH_INTERVAL_MS ; au-delà, la valeur en cache est renvoyée.
     */
    async getApplication(applicationId: string, options: { refresh?: boolean } = {}): Promise<MerchantApplication> {
        const cached = cache.get(applicationId);
        if (cached && cached.expires_at > Date.now()) {
            const canRefresh = options.refresh && Date.now() - cached.fetched_at >= MIN_REFRESH_INTERVAL_MS;
            if (!canRefresh) return cached.value;
        }

        try {
            const response = await axios.get(`${config.app_merchant_service_url}/${applicationId}`, {
                timeout: 10_000,
                headers: { "x-service-secret": config.internal_service_secret },
            });
            const application = response.data?.data as MerchantApplication | undefined;
            if (!application) throw new AppError("Application marchande introuvable", 401, "APPLICATION_NOT_FOUND");

            cache.set(applicationId, { value: application, expires_at: Date.now() + CACHE_TTL_MS, fetched_at: Date.now() });
            return application;
        } catch (error: any) {
            if (error instanceof AppError) throw error;
            if (error.response?.status === 404) {
                throw new AppError("Application marchande introuvable", 401, "APPLICATION_NOT_FOUND");
            }
            throw new AppError("Impossible de vérifier l'application marchande", 503, "SERVICE_UNAVAILABLE");
        }
    },
};
