import dotenv from "dotenv";
import fs from "fs";
import path from "path";
import { EventBus } from "@lupetopay/event-bus";

dotenv.config();

function required(name: string): string {
    const value = process.env[name];
    if (!value) throw new Error(`${name} doit être défini pour démarrer le payment-service`);
    return value;
}

const apiKeysPublicKeyPath = path.resolve(process.cwd(), process.env.API_KEYS_PUBLIC_KEY_PATH || "keys/api_keys_rsa_public.pem");

export const config = {
    server_port: Number(process.env.SERVER_PORT) || 3301,
    internal_service_secret: required("INTERNAL_SERVICE_SECRET"),
    operator_service_url: (process.env.OPERATOR_SERVICE_URL || "http://localhost:3304").replace(/\/+$/, ""),
    app_merchant_service_url: (process.env.APP_MERCHANT_SERVICE_URL || "http://localhost:3302").replace(/\/+$/, ""),
    auth_service_url: (process.env.AUTH_SERVICE_URL || "http://localhost:3300").replace(/\/+$/, ""),
    /** Clé publique des tokens de clé API, signés en RS256 par l'auth-service. */
    api_keys_public_key: fs.readFileSync(apiKeysPublicKeyPath, "utf8"),
    /** Relances vers l'operator-service tant qu'il ne répond pas. */
    dispatch_retry_after_ms: 30_000,
    dispatch_max_age_ms: 10 * 60_000,
    /** Relecture du statut si aucun événement opérateur n'est arrivé. */
    status_check_after_ms: 2 * 60_000,
    jobs_interval_ms: 30_000,
};

export const eventBus = new EventBus();
