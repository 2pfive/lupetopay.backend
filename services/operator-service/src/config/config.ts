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

/**
 * YabetooPay : exécuteur des demandes de collecte en PRODUCTION, utilisé à la place de l'appel direct
 * à l'opérateur. Il ne remplace aucun connecteur. Désactivé (donc appel direct) sans YABETOO_SECRET_KEY.
 */
export interface YabetooConfig {
    secret_key: string;
    base_url: string;
    /** Secret de signature des webhooks ; vide : webhooks refusés (le polling suffit). */
    webhook_secret: string;
    /** YabetooPay exige l'identité du payeur ; LupétoPay ne la collecte pas : valeurs par défaut. */
    payer_first_name: string;
    payer_last_name: string;
    receipt_email: string;
}

function loadYabetoo(): YabetooConfig | null {
    const secret_key = process.env.YABETOO_SECRET_KEY || "";
    if (!secret_key) return null;

    if (!/^sk_(test|live)_/.test(secret_key)) {
        throw new Error("YABETOO_SECRET_KEY doit commencer par sk_test_ ou sk_live_");
    }
    const receipt_email = process.env.YABETOO_RECEIPT_EMAIL || "";
    if (!receipt_email) {
        throw new Error("YABETOO_RECEIPT_EMAIL doit être défini (adresse de reçu exigée par YabetooPay)");
    }

    return {
        secret_key,
        base_url: (process.env.YABETOO_BASE_URL
            || (secret_key.startsWith("sk_live_") ? "https://pay.api.yabetoopay.com" : "https://pay.sandbox.yabetoopay.com")
        ).replace(/\/+$/, ""),
        webhook_secret: process.env.YABETOO_WEBHOOK_SECRET || "",
        payer_first_name: process.env.YABETOO_PAYER_FIRST_NAME || "Client",
        payer_last_name: process.env.YABETOO_PAYER_LAST_NAME || "LupétoPay",
        receipt_email,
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
    yabetoo: loadYabetoo(),
    /** Vide en local : MoMo ne peut pas joindre localhost, le polling prend le relais. */
    momo_callback_base_url: (process.env.MOMO_CALLBACK_BASE_URL || "").replace(/\/+$/, ""),
    reconciliation_interval_ms: Number(process.env.RECONCILIATION_INTERVAL_MS) || 20_000,
    collection_max_pending_minutes: Number(process.env.COLLECTION_MAX_PENDING_MINUTES) || 30,
};

export const eventBus = new EventBus();
