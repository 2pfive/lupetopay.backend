import type { Environment } from "../../config/config";
import {
    ProviderError,
    type BalanceResult,
    type CollectionExecution,
    type CollectionProvider,
    type CollectionRequest,
    type CollectionRequestResult,
    type CollectionStatusResult,
    type ProviderCollectionStatus,
} from "../provider.types";
import { getMomoCollectionClient } from "./momo.client";
import { yabetooExecutor } from "../../executors/yabetoo.executor";

/** Réponse de GET /collection/v1_0/requesttopay/{referenceId}. */
interface MomoRequestToPayStatus {
    amount?: string;
    currency?: string;
    financialTransactionId?: string;
    externalId?: string;
    payer?: { partyIdType: string; partyId: string };
    status: string;
    /** Chaîne (ex: "APPROVAL_REJECTED") ou objet { code, message } selon les versions. */
    reason?: string | { code?: string; message?: string };
}

/**
 * Le pare-feu de MTN rejette la demande entière dès qu'un message contient un caractère comme
 * # ' & ( ) % ? ! ou un emoji. Ces textes ne sont qu'informatifs : on n'y garde que les lettres
 * latines, les chiffres et la ponctuation acceptée, dans la limite de 160 caractères.
 * La description d'origine reste intacte côté LupétoPay.
 */
export function sanitizeMessage(value: string | undefined): string {
    return (value ?? "")
        .normalize("NFKC")
        .replace(/&/g, " et ")
        .replace(/°/g, "o")
        .replace(/[^\p{Script=Latin}0-9 .,_:/+=@-]/gu, " ")
        .replace(/ +/g, " ")
        .trim()
        .slice(0, 160);
}

const FINAL_STATUSES: Record<string, ProviderCollectionStatus> = {
    SUCCESSFUL: "SUCCESSFUL",
    FAILED: "FAILED",
    REJECTED: "FAILED",
    TIMEOUT: "FAILED",
};

/**
 * Connecteur MTN MoMo — produit Collection (request to pay).
 * Endpoints utilisés, tels que testés dans la collection Postman sandbox :
 *   POST /collection/v1_0/requesttopay            -> 202 Accepted (asynchrone)
 *   GET  /collection/v1_0/requesttopay/{ref}       -> statut
 *   GET  /collection/v1_0/accountholder/msisdn/{msisdn}/active
 *   GET  /collection/v1_0/account/balance
 */
export class MomoCollectionProvider implements CollectionProvider {
    readonly operator_code = "MTN_CG";

    forcedCurrency(environment: Environment): string | null {
        // La sandbox MoMo refuse toute autre devise que l'EUR.
        return environment === "SANDBOX" ? getMomoCollectionClient(environment).settingsSnapshot.currency : null;
    }

    async requestCollection(environment: Environment, request: CollectionRequest): Promise<CollectionRequestResult> {
        // Production : l'exécution de la demande est déléguée à YabetooPay quand il est configuré.
        // Le connecteur reste MoMo ; seul l'accès à l'opérateur est contourné.
        if (environment === "PRODUCTION" && yabetooExecutor.isEnabled()) {
            return yabetooExecutor.requestCollection(request, "mtn");
        }

        const client = getMomoCollectionClient(environment);

        const response = await client.request({
            method: "POST",
            path: "/collection/v1_0/requesttopay",
            headers: {
                "Content-Type": "application/json",
                // Doit être un UUID v4 unique par transaction : réutiliser celui de
                // l'API User (comme dans la collection Postman) provoque un 409.
                "X-Reference-Id": request.reference,
                ...(request.callback_url ? { "X-Callback-Url": request.callback_url } : {}),
            },
            data: {
                amount: request.amount,
                currency: request.currency,
                externalId: request.external_id,
                payer: { partyIdType: "MSISDN", partyId: request.msisdn },
                // MoMo limite ces champs (160 caractères) et les affiche au payeur.
                payerMessage: sanitizeMessage(request.payer_message),
                payeeNote: sanitizeMessage(request.payee_note),
            },
        });

        // MoMo n'accepte une demande que par un 202 ; toute autre réponse laisse l'issue à vérifier.
        if (response.status !== 202) {
            throw new ProviderError(
                `Réponse inattendue de MTN MoMo (HTTP ${response.status})`,
                response.status, "UNEXPECTED_RESPONSE", true, { body: String(JSON.stringify(response.data) ?? "").slice(0, 500) },
            );
        }

        return { http_status: response.status, executor: "DIRECT" };
    }

    async getCollectionStatus(environment: Environment, reference: string, execution?: CollectionExecution): Promise<CollectionStatusResult> {
        // Le statut est relu chez l'exécuteur qui a reçu la demande, même si la configuration a changé depuis.
        if (execution?.executor === "YABETOO") return yabetooExecutor.getStatus(execution.reference);

        const client = getMomoCollectionClient(environment);
        const response = await client.request<MomoRequestToPayStatus>({
            method: "GET",
            path: `/collection/v1_0/requesttopay/${reference}`,
        });

        const body = response.data;
        const raw_status = String(body.status ?? "UNKNOWN").toUpperCase();
        const status = FINAL_STATUSES[raw_status] ?? "PENDING";
        const reason = typeof body.reason === "string" ? body.reason : body.reason?.code ?? body.reason?.message;

        return {
            status,
            raw_status,
            provider_transaction_id: body.financialTransactionId,
            failure_reason: status === "FAILED" ? (reason || raw_status) : undefined,
            raw: body,
        };
    }

    async isAccountHolderActive(environment: Environment, msisdn: string): Promise<boolean> {
        const client = getMomoCollectionClient(environment);
        try {
            const response = await client.request<{ result: boolean }>({
                method: "GET",
                path: `/collection/v1_0/accountholder/msisdn/${msisdn}/active`,
            });
            return response.data?.result === true;
        } catch (error) {
            if (error instanceof ProviderError && error.http_status === 404) return false;
            throw error;
        }
    }

    async getBalance(environment: Environment): Promise<BalanceResult> {
        const client = getMomoCollectionClient(environment);
        const response = await client.request<{ availableBalance: string; currency: string }>({
            method: "GET",
            path: "/collection/v1_0/account/balance",
        });
        return { available_balance: response.data.availableBalance, currency: response.data.currency };
    }
}
