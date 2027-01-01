/**
 * Motifs d'échec renvoyés au marchand : un message lisible en français, en plus du code et du
 * texte brut de l'opérateur (utile au support, pas toujours compréhensible pour un client final).
 */

const MESSAGES: Record<string, string> = {
    // refus ou abandon du payeur
    APPROVAL_REJECTED: "Le payeur a refusé le paiement.",
    PAYMENT_NOT_APPROVED: "Le payeur n'a pas validé le paiement.",
    TRANSACTION_CANCELED: "La transaction a été annulée.",
    EXPIRED: "La demande a expiré avant d'être validée par le payeur.",
    // compte du payeur
    NOT_ENOUGH_FUNDS: "Solde insuffisant sur le compte du payeur.",
    PAYER_NOT_FOUND: "Le numéro du payeur est introuvable ou n'est pas un compte mobile money actif.",
    PAYER_LIMIT_REACHED: "Le payeur a atteint sa limite de transaction.",
    // compte marchand ou configuration
    PAYEE_NOT_FOUND: "Le compte marchand est introuvable chez l'opérateur.",
    PAYEE_NOT_ALLOWED_TO_RECEIVE: "Le compte marchand n'est pas autorisé à recevoir ce paiement.",
    NOT_ALLOWED: "Opération non autorisée par l'opérateur pour ce compte.",
    NOT_ALLOWED_TARGET_ENVIRONMENT: "Opération non autorisée par l'opérateur pour cet environnement.",
    INVALID_CURRENCY: "Devise non acceptée par l'opérateur.",
    // Yabetoo
    ACCOUNT_BLOCKED: "Le compte mobile money du payeur est bloqué.",
    INSUFFICIENT_FUNDS: "Solde insuffisant sur le compte du payeur.",
    // opérateur
    INTERNAL_PROCESSING_ERROR: "Erreur de traitement chez l'opérateur. Réessayez avec une nouvelle référence.",
    SERVICE_UNAVAILABLE: "Le service de l'opérateur est momentanément indisponible.",
    COULD_NOT_PERFORM_TRANSACTION: "L'opérateur n'a pas pu effectuer la transaction.",
    TRANSACTION_NOT_FOUND: "Transaction introuvable chez l'opérateur.",
    RESOURCE_NOT_FOUND: "Transaction introuvable chez l'opérateur.",
    // codes propres à la plateforme
    OPERATOR_REJECTED: "L'opérateur a refusé la demande.",
    OPERATOR_REQUEST_BLOCKED: "L'opérateur a bloqué la demande avant de la traiter. Contactez le support LupétoPay.",
    OPERATOR_FAILED: "Le paiement a échoué chez l'opérateur.",
};

/**
 * Causes élémentaires que les opérateurs assemblent dans un même code, par exemple MTN :
 * LOW_BALANCE_OR_PAYEE_LIMIT_REACHED_OR_NOT_ALLOWED. Chaque cause est traduite séparément.
 */
const CAUSES: Record<string, string> = {
    LOW_BALANCE: "solde insuffisant",
    INSUFFICIENT_BALANCE: "solde insuffisant",
    INSUFFICIENT_FUNDS: "solde insuffisant",
    NOT_ENOUGH_FUNDS: "solde insuffisant",
    PAYER_LIMIT_REACHED: "plafond du compte du payeur atteint",
    PAYEE_LIMIT_REACHED: "plafond du compte marchand atteint",
    LIMIT_REACHED: "plafond de transaction atteint",
    NOT_ALLOWED: "opération non autorisée",
    PAYEE_NOT_ALLOWED_TO_RECEIVE: "compte marchand non autorisé à recevoir ce paiement",
    ACCOUNT_BLOCKED: "compte bloqué",
    ACCOUNT_SUSPENDED: "compte suspendu",
    ACCOUNT_INACTIVE: "compte inactif",
    ACCOUNT_NOT_FOUND: "compte introuvable",
    PAYER_NOT_FOUND: "numéro du payeur introuvable",
    PAYEE_NOT_FOUND: "compte marchand introuvable",
    INVALID_MSISDN: "numéro de téléphone invalide",
    INVALID_CURRENCY: "devise non acceptée",
    APPROVAL_REJECTED: "paiement refusé par le payeur",
    PAYMENT_NOT_APPROVED: "paiement non validé par le payeur",
    TIMEOUT: "délai dépassé",
    EXPIRED: "demande expirée",
};

/** Traduit un code (simple ou composé avec _OR_ / _AND_) ; null si une seule cause est inconnue. */
export function translateCode(code: string): string | null {
    const parts = code.split(/_(?:OR|AND)_/);
    const translated = parts.map((part) => CAUSES[part.trim().toUpperCase()]);
    if (translated.some((text) => !text)) return null;
    const list = translated as string[];
    const joined = list.length === 1 ? list[0] : `${list.slice(0, -1).join(", ")} ou ${list[list.length - 1]}`;
    return `${joined.charAt(0).toUpperCase()}${joined.slice(1)}.`;
}

const GENERIC = "Le paiement n'a pas abouti.";
const LOOKS_LIKE_CODE = /^[A-Z][A-Z0-9_]{2,49}$/;

export interface FailureView {
    /** Code stable, utilisable par le programme du marchand. */
    code: string;
    /** Motif lisible, destiné à être affiché ou journalisé. */
    reason: string;
    /** Texte brut renvoyé par l'opérateur, quand il apporte une information en plus. */
    operator_reason: string | null;
}

/** Codes génériques de la plateforme : si l'opérateur donne une explication précise, elle est plus utile. */
const GENERIC_CODES = new Set(["OPERATOR_REJECTED", "OPERATOR_FAILED"]);

export function describeFailure(code: string, operatorReason: string | null | undefined): FailureView {
    const raw = operatorReason?.trim() || null;
    const known = MESSAGES[code] ?? (raw && MESSAGES[raw]) ?? translateCode(code) ?? (raw && LOOKS_LIKE_CODE.test(raw) ? translateCode(raw) : null);
    // un texte déjà lisible de l'opérateur (et non un simple code)
    const readable = raw && !LOOKS_LIKE_CODE.test(raw) ? raw : null;

    const reason = (GENERIC_CODES.has(code) ? readable ?? known : known ?? readable) ?? GENERIC;
    return {
        code,
        reason,
        // le texte brut n'est ajouté que s'il apporte autre chose que le motif déjà affiché
        operator_reason: raw && raw !== code && raw !== reason && raw !== known ? raw : null,
    };
}

/** Motif affiché dans l'historique d'un paiement : lisible pour un échec ou une expiration, brut sinon. */
export function historyReason(toStatus: string, reason: string | null, failureCode: string | null): string | null {
    if (toStatus !== "FAILED" && toStatus !== "EXPIRED") return reason;
    return describeFailure(failureCode ?? reason ?? toStatus, reason).reason;
}

/** Phrase de l'enveloppe de réponse : le statut et, si le paiement a échoué, son motif. */
export function paymentMessage(status: string, failure: FailureView | null, fallback: string): string {
    if (status === "FAILED") return `Paiement échoué : ${failure?.reason ?? GENERIC}`;
    if (status === "EXPIRED") return `Paiement expiré : ${failure?.reason ?? MESSAGES.EXPIRED}`;
    return fallback;
}
