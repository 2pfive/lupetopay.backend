import axios from "axios";
import { services } from "../config";

export interface MerchantApplication {
    id: string;
    workspace_id: string;
    name: string;
    webhook_url: string | null;
    environment: "SANDBOX" | "PRODUCTION" | null;
}

const headers = () => ({ "x-service-secret": services.internalSecret });

export const MerchantAppClient = {
    async getApplication(applicationId: string): Promise<MerchantApplication> {
        const response = await axios.get(`${services.appMerchantUrl}/${applicationId}`, { timeout: 10_000, headers: headers() });
        const application = response.data?.data as MerchantApplication | undefined;
        if (!application) throw new Error("Application marchande introuvable");
        return application;
    },

    /** Secret de signature des webhooks de l'application (créé à la première demande). */
    async getWebhookSecret(applicationId: string): Promise<{ secret: string }> {
        const response = await axios.get(`${services.appMerchantUrl}/${applicationId}/webhook-secret`, { timeout: 10_000, headers: headers() });
        const secret = response.data?.data?.secret;
        if (typeof secret !== "string" || !secret) throw new Error("Secret de webhook indisponible");
        return { secret };
    },
};
