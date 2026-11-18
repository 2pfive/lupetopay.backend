import type { Environment } from "../config/config";

/** Statut tel que renvoyé par l'opérateur, ramené à 3 valeurs. */
export type ProviderCollectionStatus = "PENDING" | "SUCCESSFUL" | "FAILED";

export interface CollectionRequest {
    /** Référence unique de la collecte (UUID v4), réutilisée pour interroger le statut. */
    reference: string;
    amount: string;
    currency: string;
    msisdn: string;
    /** Référence côté LupétoPay transmise à l'opérateur (externalId). */
    external_id: string;
    payer_message?: string;
    payee_note?: string;
    callback_url?: string;
}

export interface CollectionStatusResult {
    status: ProviderCollectionStatus;
    raw_status: string;
    provider_transaction_id?: string;
    failure_reason?: string;
    raw: unknown;
}

export interface BalanceResult {
    available_balance: string;
    currency: string;
}

/**
 * Contrat commun à tous les connecteurs opérateur (MTN MoMo, Airtel, …).
 * Le reste du service ne manipule jamais d'API opérateur directement.
 */
export interface CollectionProvider {
    readonly operator_code: string;
    /** Devise imposée par l'environnement (ex: EUR en sandbox MoMo), sinon null. */
    forcedCurrency(environment: Environment): string | null;
    requestCollection(environment: Environment, request: CollectionRequest): Promise<{ http_status: number }>;
    getCollectionStatus(environment: Environment, reference: string): Promise<CollectionStatusResult>;
    isAccountHolderActive(environment: Environment, msisdn: string): Promise<boolean>;
    getBalance(environment: Environment): Promise<BalanceResult>;
}

/**
 * Erreur d'un appel opérateur.
 * `outcome_unknown` = la requête a pu être prise en compte malgré l'erreur
 * (timeout, 5xx, réseau) : il ne faut PAS conclure à un échec, mais vérifier
 * le statut plus tard.
 */
export class ProviderError extends Error {
    constructor(
        message: string,
        public readonly http_status: number | null,
        public readonly code: string | null,
        public readonly outcome_unknown: boolean,
        public readonly raw?: unknown,
    ) {
        super(message);
        this.name = "ProviderError";
    }
}
