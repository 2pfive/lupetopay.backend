import crypto from "crypto";
import axios, { type AxiosRequestConfig } from "axios";
import { config, type YabetooConfig } from "../config/config";
import { ProviderError, type ProviderCollectionStatus } from "../providers/provider.types";
import { toProviderError } from "../providers/mtn-momo/momo.client";

/**
 * Client de l'API « payment intents » de YabetooPay (Mobile Money MTN / Airtel, Congo).
 * Documentation : https://docs.yabetoopay.com/fr/api-reference/payment-intent/create
 *   POST /v1/payment-intents                 -> crée l'intention (id + clientSecret)
 *   POST /v1/payment-intents/{id}/confirm    -> envoie la demande au payeur ; l'appel reste ouvert
 *                                               jusqu'à sa validation sur le téléphone (~90 s max)
 *   GET  /v1/payment-intents/{id}            -> statut
 */

const REQUEST_TIMEOUT_MS = 20_000;
/** La confirmation attend que le payeur valide sur son téléphone. */
const CONFIRM_TIMEOUT_MS = 150_000;

export interface YabetooIntentState {
    status: ProviderCollectionStatus;
    raw_status: string;
    transaction_id: string | null;
    failure_reason: string | null;
    raw: unknown;
}

const SUCCEEDED = new Set(["succeeded", "success", "successful", "completed", "paid"]);
const FAILED = new Set(["failed", "expired", "canceled", "cancelled", "rejected"]);

/** Les statuts varient selon les pages de la documentation : on les ramène à trois issues. */
export function toIntentState(body: Record<string, unknown>): YabetooIntentState {
    const raw_status = String(body.status ?? "").toLowerCase();
    const text = (value: unknown) => (typeof value === "string" && value !== "" ? value : null);
    // Le motif d'un échec est porté par la charge (charges[]), pas par l'intention : on prend
    // celui de la dernière charge qui en renseigne un. Exemple reçu : failureCode « account_blocked »,
    // failureMessage « LOW_BALANCE_OR_PAYEE_LIMIT_REACHED_OR_NOT_ALLOWED ».
    const charges = Array.isArray(body.charges) ? (body.charges as unknown[]) : [];
    const failedCharge = [...charges].reverse().find(
        (charge): charge is Record<string, unknown> =>
            !!charge && typeof charge === "object" && Boolean((charge as Record<string, unknown>).failureCode || (charge as Record<string, unknown>).failureMessage),
    );
    const failureCode = text(body.failureCode) ?? text(failedCharge?.failureCode);
    const failureMessage = text(body.failureMessage) ?? text(failedCharge?.failureMessage);

    return {
        status: SUCCEEDED.has(raw_status) ? "SUCCESSFUL" : FAILED.has(raw_status) ? "FAILED" : "PENDING",
        raw_status: raw_status.toUpperCase() || "UNKNOWN",
        transaction_id: text(body.financialTransactionId) ?? text(body.transactionId)
            ?? text((charges[charges.length - 1] as Record<string, unknown> | undefined)?.financialTransactionId),
        // Le message reprend le motif de l'opérateur (ex. MTN : LOW_BALANCE_OR_PAYEE_LIMIT_REACHED_OR_NOT_ALLOWED),
        // plus précis que le code propre à Yabetoo (ex. account_blocked) : il est conservé en premier, en
        // majuscules pour être reconnu comme code par le payment-service. Le code Yabetoo reste dans les événements.
        failure_reason: failureMessage ?? (failureCode ? failureCode.toUpperCase() : null),
        raw: body,
    };
}

export class YabetooClient {
    constructor(private readonly settings: YabetooConfig) { }

    private async call<T = Record<string, unknown>>(options: AxiosRequestConfig & { path: string }): Promise<T> {
        const { path, ...rest } = options;
        try {
            const response = await axios.request<T>({
                ...rest,
                url: `${this.settings.base_url}${path}`,
                timeout: rest.timeout ?? REQUEST_TIMEOUT_MS,
                headers: {
                    ...rest.headers,
                    Authorization: `Bearer ${this.settings.secret_key}`,
                    Accept: "application/json",
                },
            });
            return response.data;
        } catch (error) {
            throw toProviderError(error, "Appel YabetooPay en échec");
        }
    }

    /**
     * Crée l'intention de paiement. Rien n'est débité tant qu'elle n'est pas confirmée :
     * une erreur ici est donc toujours définitive (jamais « issue inconnue »).
     */
    async createIntent(input: { amount: number; description: string; reference: string }) {
        try {
            const data = await this.call({
                method: "POST",
                path: "/v1/payment-intents",
                headers: { "Content-Type": "application/json" },
                data: { amount: input.amount, currency: "xaf", description: input.description, metadata: { reference: input.reference } },
            });
            const id = typeof data.id === "string" ? data.id : "";
            const client_secret = typeof data.clientSecret === "string" ? data.clientSecret : "";
            if (!id || !client_secret) {
                throw new ProviderError("YabetooPay : réponse de création sans id ou clientSecret", 200, "INVALID_RESPONSE", false, data);
            }
            return { id, client_secret };
        } catch (error) {
            if (error instanceof ProviderError && error.outcome_unknown) {
                throw new ProviderError(error.message, error.http_status, error.code, false, error.raw);
            }
            throw error;
        }
    }

    async confirmIntent(input: {
        id: string;
        client_secret: string;
        first_name: string;
        last_name: string;
        email: string;
        msisdn: string;
        operator_name: "mtn" | "airtel";
    }): Promise<YabetooIntentState> {
        const data = await this.call({
            method: "POST",
            path: `/v1/payment-intents/${encodeURIComponent(input.id)}/confirm`,
            headers: { "Content-Type": "application/json" },
            timeout: CONFIRM_TIMEOUT_MS,
            data: {
                client_secret: input.client_secret,
                first_name: input.first_name,
                last_name: input.last_name,
                receipt_email: input.email,
                payment_method_data: { type: "momo", momo: { country: "cg", msisdn: input.msisdn, operator_name: input.operator_name } },
            },
        });
        return toIntentState(data);
    }

    async getIntent(id: string): Promise<YabetooIntentState> {
        return toIntentState(await this.call({ method: "GET", path: `/v1/payment-intents/${encodeURIComponent(id)}` }));
    }
}

let client: YabetooClient | null = null;

export function getYabetooClient(): YabetooClient {
    if (!config.yabetoo) {
        throw new ProviderError("YabetooPay n'est pas configuré", null, "YABETOO_NOT_CONFIGURED", false);
    }
    client ??= new YabetooClient(config.yabetoo);
    return client;
}

/**
 * Vérifie la signature d'un webhook : HMAC-SHA256 de « {timestamp}.{corps brut} » avec le secret.
 * L'en-tête peut valoir « t=…,v1=… » ou « v1=… » (les deux formes figurent dans la documentation).
 */
export function verifyWebhookSignature(
    rawBody: Buffer,
    signatureHeader: string,
    timestampHeader: string,
    secret: string,
    now = Date.now(),
    toleranceSeconds = 600,
): boolean {
    const parts = Object.fromEntries(
        signatureHeader.split(",").map((part) => {
            const [key, ...rest] = part.trim().split("=");
            return [key ?? "", rest.join("=")];
        }),
    );
    const timestamp = parts.t || timestampHeader;
    const provided = parts.v1 || (signatureHeader.includes("=") ? "" : signatureHeader.trim());
    if (!timestamp || !provided || !/^\d+$/.test(timestamp)) return false;
    if (Math.abs(now / 1000 - Number(timestamp)) > toleranceSeconds) return false;

    const expected = crypto.createHmac("sha256", secret).update(`${timestamp}.`).update(rawBody).digest("hex");
    const a = Buffer.from(expected, "hex");
    const b = Buffer.from(provided, "hex");
    return a.length === b.length && crypto.timingSafeEqual(a, b);
}
