import type { Environment } from "../config/config";

export interface InitiateCollectionDTO {
    payment_id: string;
    /** Montant entier, en unités de la devise (XAF n'a pas de décimales). */
    amount: string;
    currency: string;
    msisdn: string;
    environment: Environment;
    operator_code?: string;
    payer?: { first_name?: string; last_name?: string; email?: string };
    payer_message?: string;
    payee_note?: string;
}

/** Charge utile de l'événement operator.collection.updated. */
export interface CollectionUpdatedPayload {
    payment_id: string;
    collection_id: string;
    operator_code: string;
    status: "PENDING" | "SUCCESSFUL" | "FAILED" | "EXPIRED";
    provider_status: string | null;
    provider_transaction_id: string | null;
    failure_reason: string | null;
    completed_at: string | null;
}
