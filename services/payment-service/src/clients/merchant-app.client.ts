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

/** Cache court : évite un appel à chaque paiement sans masquer longtemps une suspension. */
const CACHE_TTL_MS = 60_000;
const cache = new Map<string, { value: MerchantApplication; expires_at: number }>();

export const MerchantAppClient = {
    async getApplication(applicationId: string): Promise<MerchantApplication> {
        const cached = cache.get(applicationId);
        if (cached && cached.expires_at > Date.now()) return cached.value;

        try {
            const response = await axios.get(`${config.app_merchant_service_url}/${applicationId}`, {
                timeout: 10_000,
                headers: { "x-service-secret": config.internal_service_secret },
            });
            const application = response.data?.data as MerchantApplication | undefined;
            if (!application) throw new AppError("Application marchande introuvable", 401, "APPLICATION_NOT_FOUND");

            cache.set(applicationId, { value: application, expires_at: Date.now() + CACHE_TTL_MS });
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
