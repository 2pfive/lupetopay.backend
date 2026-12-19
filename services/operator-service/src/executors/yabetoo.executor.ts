import { logger } from "@app/shared";
import { config } from "../config/config";
import {
    ProviderError,
    type CollectionRequest,
    type CollectionRequestResult,
    type CollectionStatusResult,
} from "../providers/provider.types";
import { getYabetooClient } from "./yabetoo.client";

/** Même règle que pour MoMo : pas de caractères de remplacement ni de contrôle, 160 caractères max. */
function sanitize(value: string | undefined): string {
    return (value ?? "").replace(/[�\u0000-\u001F\u007F]/g, "").trim().slice(0, 160);
}

/**
 * Exécuteur de requêtes YabetooPay (production).
 *
 * Ce n'est PAS un connecteur : les demandes de collecte restent construites, validées et suivies par le
 * connecteur de l'opérateur (ex. MomoCollectionProvider). Seule leur exécution auprès de l'opérateur est
 * déléguée à YabetooPay, ce qui évite l'accès direct à l'opérateur en production.
 *
 * Flux : création de l'intention (synchrone) puis confirmation lancée en arrière-plan, car l'appel de
 * confirmation reste ouvert jusqu'à la validation du payeur sur son téléphone. Le statut final n'est
 * jamais déduit de la réponse de confirmation : il est relu via getStatus.
 */
export const yabetooExecutor = {
    /** Actif uniquement si YABETOO_SECRET_KEY est défini ; sinon les demandes partent en direct. */
    isEnabled(): boolean {
        return config.yabetoo !== null;
    },

    async requestCollection(request: CollectionRequest, operatorName: "mtn" | "airtel"): Promise<CollectionRequestResult> {
        const settings = config.yabetoo!;
        const client = getYabetooClient();

        if (request.currency !== "XAF") {
            throw new ProviderError("YabetooPay n'accepte que la devise XAF", 422, "CURRENCY_NOT_SUPPORTED", false);
        }

        const intent = await client.createIntent({
            amount: Number(request.amount),
            description: sanitize(request.payer_message) || `Paiement ${request.external_id}`,
            reference: request.external_id,
        });

        const settled = client
            .confirmIntent({
                id: intent.id,
                client_secret: intent.client_secret,
                // identité fournie par le marchand, sinon valeurs par défaut de la configuration
                first_name: request.payer?.first_name || settings.payer_first_name,
                last_name: request.payer?.last_name || settings.payer_last_name,
                email: request.payer?.email || settings.receipt_email,
                // les numéros congolais sont de la forme 242 + 0XXXXXXXX (le 0 est conservé)
                msisdn: `+${request.msisdn}`,
                operator_name: operatorName,
            })
            .then(() => undefined)
            .catch((error) => {
                // Timeout / 5xx : l'issue est inconnue, la réconciliation relira le statut.
                if (error instanceof ProviderError && error.outcome_unknown) {
                    logger.warn("Confirmation YabetooPay sans issue connue, vérification différée", {
                        reference: request.reference, error: error.message,
                    });
                    return;
                }
                throw error; // refus définitif (numéro invalide, solde, etc.)
            });
        // Évite un rejet non géré si l'appelant ne s'abonne pas.
        settled.catch(() => undefined);

        return { http_status: 202, executor: "YABETOO", reference: intent.id, settled };
    },

    async getStatus(executorReference: string | null | undefined): Promise<CollectionStatusResult> {
        if (!executorReference) {
            // La création de l'intention n'a jamais abouti : même traitement qu'une référence inconnue de l'opérateur.
            throw new ProviderError("Intention YabetooPay inconnue", 404, "NOT_FOUND", false);
        }
        const state = await getYabetooClient().getIntent(executorReference);
        return {
            status: state.status,
            raw_status: state.raw_status,
            provider_transaction_id: state.transaction_id ?? undefined,
            failure_reason: state.status === "FAILED" ? (state.failure_reason ?? state.raw_status) : undefined,
            raw: state.raw,
        };
    },
};
