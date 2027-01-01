import axios, { AxiosError, type AxiosRequestConfig, type AxiosResponse } from "axios";
import { config, type Environment, type MomoEnvironmentConfig } from "../../config/config";
import { ProviderError } from "../provider.types";

interface CachedToken {
    access_token: string;
    expires_at: number;
}

/** Marge avant expiration à partir de laquelle le token est renouvelé. */
const TOKEN_REFRESH_MARGIN_MS = 60_000;
const REQUEST_TIMEOUT_MS = 15_000;

/**
 * Client HTTP MoMo (produit Collection) pour un environnement donné.
 * - token OAuth (Basic apiUser:apiKey -> Bearer) mis en cache jusqu'à expiration ;
 * - un seul renouvellement à la fois, même sous charge ;
 * - en cas de 401, le token est invalidé et l'appel rejoué une fois.
 */
export class MomoCollectionClient {
    private token: CachedToken | null = null;
    private pendingToken: Promise<string> | null = null;

    constructor(public readonly environment: Environment, private readonly settings: MomoEnvironmentConfig) { }

    get settingsSnapshot(): MomoEnvironmentConfig {
        return this.settings;
    }

    private assertConfigured() {
        const { subscription_key, api_user, api_key } = this.settings;
        if (!subscription_key || !api_user || !api_key) {
            throw new ProviderError(
                `Identifiants MTN MoMo (${this.environment}) non configurés`,
                null, "MOMO_NOT_CONFIGURED", false,
            );
        }
    }

    private async fetchToken(): Promise<string> {
        const { base_url, subscription_key, api_user, api_key } = this.settings;
        const basic = Buffer.from(`${api_user}:${api_key}`).toString("base64");

        try {
            const response = await axios.post(`${base_url}/collection/token/`, null, {
                timeout: REQUEST_TIMEOUT_MS,
                headers: {
                    Authorization: `Basic ${basic}`,
                    "Ocp-Apim-Subscription-Key": subscription_key,
                },
            });
            const { access_token, expires_in } = response.data as { access_token: string; expires_in: number };
            this.token = { access_token, expires_at: Date.now() + Number(expires_in) * 1000 };
            return access_token;
        } catch (error) {
            throw toProviderError(error, "Impossible d'obtenir un token MTN MoMo");
        }
    }

    private async getToken(): Promise<string> {
        if (this.token && this.token.expires_at - TOKEN_REFRESH_MARGIN_MS > Date.now()) {
            return this.token.access_token;
        }
        if (!this.pendingToken) {
            this.pendingToken = this.fetchToken().finally(() => { this.pendingToken = null; });
        }
        return this.pendingToken;
    }

    async request<T>(options: AxiosRequestConfig & { path: string }, retried = false): Promise<AxiosResponse<T>> {
        this.assertConfigured();
        const token = await this.getToken();
        const { path, headers, ...rest } = options;

        try {
            const response = await axios.request<T>({
                ...rest,
                url: `${this.settings.base_url}${path}`,
                timeout: REQUEST_TIMEOUT_MS,
                headers: {
                    ...headers,
                    Authorization: `Bearer ${token}`,
                    "Ocp-Apim-Subscription-Key": this.settings.subscription_key,
                    "X-Target-Environment": this.settings.target_environment,
                },
            });
            assertNotBlocked(response);
            return response;
        } catch (error) {
            if (!retried && (error as AxiosError).response?.status === 401) {
                this.token = null;
                return this.request<T>(options, true);
            }
            throw toProviderError(error, "Appel MTN MoMo en échec");
        }
    }
}

/**
 * Le pare-feu placé devant l'API MoMo répond 200 avec une page HTML quand il rejette une requête :
 * elle n'a jamais atteint MoMo, ce n'est donc ni un succès ni une issue inconnue.
 */
function assertNotBlocked(response: AxiosResponse) {
    if (!String(response.headers["content-type"] ?? "").includes("text/html")) return;
    throw new ProviderError(
        "Requête rejetée par le pare-feu de MTN MoMo",
        response.status, "OPERATOR_REQUEST_BLOCKED", false, { body: String(response.data).slice(0, 500) },
    );
}

/**
 * Traduit une erreur axios en ProviderError.
 * Timeout, erreur réseau ou 5xx : l'issue est inconnue (la requête a pu passer).
 */
export function toProviderError(error: unknown, fallback: string): ProviderError {
    if (error instanceof ProviderError) return error;

    const axiosError = error as AxiosError<{ message?: string; code?: string }>;
    const status = axiosError.response?.status ?? null;
    const body = axiosError.response?.data;
    const outcomeUnknown = status === null || status >= 500;
    // MoMo répond souvent sans corps (ex: 400 vide) : l'endpoint est alors le seul indice.
    const endpoint = `${(axiosError.config?.method ?? "").toUpperCase()} ${(axiosError.config?.url ?? "").replace(/^https?:\/\/[^/]+/, "")}`.trim();

    return new ProviderError(
        `${body?.message || axiosError.message || fallback}${endpoint ? ` (${endpoint})` : ""}`,
        status,
        body?.code ?? (status ? `HTTP_${status}` : axiosError.code ?? null),
        outcomeUnknown,
        { endpoint, body: body ?? null },
    );
}

const clients = new Map<Environment, MomoCollectionClient>();

export function getMomoCollectionClient(environment: Environment): MomoCollectionClient {
    let client = clients.get(environment);
    if (!client) {
        client = new MomoCollectionClient(environment, config.momo[environment]);
        clients.set(environment, client);
    }
    return client;
}
