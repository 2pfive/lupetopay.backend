import dotenv from "dotenv";
import { EventBus } from "@lupetopay/event-bus";

dotenv.config();

export type Environment = "SANDBOX" | "PRODUCTION";

export interface MomoEnvironmentConfig {
    base_url: string;
    target_environment: string;
    subscription_key: string;
    api_user: string;
    api_key: string;
    /** Devise imposée par l'environnement MoMo (EUR en sandbox). */
    currency: string;
}

function momoConfig(prefix: "SANDBOX" | "PRODUCTION", defaults: { base_url: string; target: string; currency: string }): MomoEnvironmentConfig {
    return {
        base_url: process.env[`MOMO_${prefix}_BASE_URL`] || defaults.base_url,
        target_environment: process.env[`MOMO_${prefix}_TARGET_ENVIRONMENT`] || defaults.target,
        subscription_key: process.env[`MOMO_${prefix}_COLLECTION_SUBSCRIPTION_KEY`] || "",
        api_user: process.env[`MOMO_${prefix}_COLLECTION_API_USER`] || "",
        api_key: process.env[`MOMO_${prefix}_COLLECTION_API_KEY`] || "",
        currency: process.env[`MOMO_${prefix}_CURRENCY`] || defaults.currency,
    };
}

const internal_service_secret = process.env.INTERNAL_SERVICE_SECRET || "";

if (!internal_service_secret) {
    // Sans secret, la vérification des appels internes laisserait tout passer.
    throw new Error("INTERNAL_SERVICE_SECRET doit être défini pour démarrer l'operator-service");
}

export const config = {
    server_port: Number(process.env.SERVER_PORT) || 3304,
    internal_service_secret,
    momo: {
        SANDBOX: momoConfig("SANDBOX", {
            base_url: "https://sandbox.momodeveloper.mtn.com",
            target: "sandbox",
            currency: "EUR",
        }),
        PRODUCTION: momoConfig("PRODUCTION", {
            base_url: "https://proxy.momoapi.mtn.com",
            target: "mtncongo",
            currency: "XAF",
        }),
    } satisfies Record<Environment, MomoEnvironmentConfig>,
    /** Vide en local : MoMo ne peut pas joindre localhost, le polling prend le relais. */
    momo_callback_base_url: (process.env.MOMO_CALLBACK_BASE_URL || "").replace(/\/+$/, ""),
    reconciliation_interval_ms: Number(process.env.RECONCILIATION_INTERVAL_MS) || 20_000,
    collection_max_pending_minutes: Number(process.env.COLLECTION_MAX_PENDING_MINUTES) || 30,
};

export const eventBus = new EventBus();
