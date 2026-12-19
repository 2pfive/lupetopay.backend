import axios, { AxiosError } from "axios";
import { config } from "../config/config";

export type CollectionStatus = "PENDING" | "SUCCESSFUL" | "FAILED" | "EXPIRED";

export interface OperatorCollection {
    id: string;
    payment_id: string;
    operator_code: string;
    /** Numéro normalisé par l'operator-service (format international sans +). */
    payer_msisdn: string;
    status: CollectionStatus;
    provider_status: string | null;
    provider_transaction_id: string | null;
    failure_reason: string | null;
    completed_at: string | null;
}

export interface InitiateCollectionInput {
    payment_id: string;
    amount: string;
    currency: string;
    msisdn: string;
    /** Identité du payeur (facultative) : utilisée par l'exécuteur YabetooPay en production. */
    payer_first_name?: string;
    payer_last_name?: string;
    payer_email?: string;
    environment: "SANDBOX" | "PRODUCTION";
    operator_code?: string;
    payer_message?: string;
    payee_note?: string;
}

/**
 * `rejected` = l'operator-service a refusé la demande (4xx, définitif).
 * Sinon il est injoignable ou en erreur (issue inconnue) : on peut réessayer,
 * l'initiation étant idempotente par payment_id.
 */
export class OperatorClientError extends Error {
    constructor(
        message: string,
        public readonly rejected: boolean,
        public readonly http_status: number | null,
        public readonly code: string | null,
    ) {
        super(message);
        this.name = "OperatorClientError";
    }
}

const http = axios.create({
    baseURL: config.operator_service_url,
    timeout: 20_000,
    headers: { "x-service-secret": config.internal_service_secret },
});

function toClientError(error: unknown): OperatorClientError {
    const axiosError = error as AxiosError<{ message?: string; code?: string }>;
    const status = axiosError.response?.status ?? null;
    const rejected = status !== null && status >= 400 && status < 500;
    return new OperatorClientError(
        axiosError.response?.data?.message || axiosError.message || "Operator-service injoignable",
        rejected,
        status,
        axiosError.response?.data?.code ?? null,
    );
}

export interface AdminOperator {
    code: string;
    name: string;
    country_code: string;
    dial_code: string;
    currency: string;
    msisdn_prefixes: string[];
    enabled: boolean;
    has_connector: boolean;
    updated_at: string;
    last_30_days: { total: number; successful: number; failed: number; pending: number };
}

export const OperatorClient = {
    async listForAdmin(): Promise<AdminOperator[]> {
        try {
            return (await http.get("/operators/admin")).data.data;
        } catch (error) {
            throw toClientError(error);
        }
    },

    async updateOperator(code: string, input: Record<string, unknown>): Promise<AdminOperator> {
        try {
            return (await http.patch(`/operators/${encodeURIComponent(code)}`, input)).data.data;
        } catch (error) {
            throw toClientError(error);
        }
    },

    async initiateCollection(input: InitiateCollectionInput): Promise<OperatorCollection> {
        try {
            const response = await http.post("/collections", input);
            return response.data.data;
        } catch (error) {
            throw toClientError(error);
        }
    },

    /** `refresh` : demande à l'operator-service de réinterroger l'opérateur. */
    async getCollection(paymentId: string, refresh = false): Promise<OperatorCollection | null> {
        try {
            const response = await http.get(`/collections/payment/${paymentId}`, { params: { refresh } });
            return response.data.data;
        } catch (error) {
            const clientError = toClientError(error);
            if (clientError.http_status === 404) return null;
            throw clientError;
        }
    },
};
