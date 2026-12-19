import { AppError } from "@app/shared";

export interface CreatePaymentInput {
    amount: string;
    currency: string;
    payer_msisdn: string;
    payer_first_name?: string;
    payer_last_name?: string;
    payer_email?: string;
    operator_code?: string;
    merchant_reference: string;
    description?: string;
    metadata?: Record<string, unknown>;
}

const MAX_METADATA_BYTES = 2048;

/** Champ texte facultatif du payeur : espaces rognés, caractères de contrôle et U+FFFD refusés. */
function optionalPayerText(value: unknown, field: string, max: number): string | undefined {
    if (value === undefined || value === null || value === "") return undefined;
    const text = String(value).trim();
    if (!text) return undefined;
    if (text.length > max) fail(`${field} : ${max} caractères maximum`, "INVALID_PAYER");
    if (/[�\u0000-\u001F\u007F]/.test(text)) fail(`${field} contient des caractères invalides (UTF-8 attendu)`, "INVALID_ENCODING");
    return text;
}

function fail(message: string, code = "VALIDATION_ERROR"): never {
    throw new AppError(message, 400, code);
}

/**
 * Valide le corps de POST /collections.
 * {
 *   "amount": 1000, "currency": "XAF",
 *   "payer": { "msisdn": "242069371929", "first_name": "Jean", "last_name": "Mabiala", "email": "jean@exemple.com" },
 *                                       // first_name, last_name, email : facultatifs (exigés par YabetooPay en production)
 *   "operator": "MTN_CG",              // facultatif : déduit du numéro
 *   "merchant_reference": "CMD-2026-0001",
 *   "description": "Commande #0001",
 *   "metadata": { ... }
 * }
 */
export function validateCreatePayment(body: any): CreatePaymentInput {
    if (!body || typeof body !== "object") fail("Corps de requête invalide");

    const amount = String(body.amount ?? "").trim();
    // Montants entiers : XAF n'a pas de décimales et MoMo attend un entier.
    if (!/^[1-9]\d{0,11}$/.test(amount)) fail("amount doit être un entier strictement positif", "INVALID_AMOUNT");

    const currency = String(body.currency ?? "XAF").trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(currency)) fail("currency invalide (code ISO 4217 attendu)", "INVALID_CURRENCY");

    const payer_msisdn = String(body.payer?.msisdn ?? "").replace(/[\s.\-()]/g, "");
    if (!/^\+?\d{8,15}$/.test(payer_msisdn)) fail("payer.msisdn invalide", "INVALID_MSISDN");

    const payer_first_name = optionalPayerText(body.payer?.first_name, "payer.first_name", 60);
    const payer_last_name = optionalPayerText(body.payer?.last_name, "payer.last_name", 60);
    const payer_email = optionalPayerText(body.payer?.email, "payer.email", 120);
    if (payer_email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payer_email)) fail("payer.email invalide", "INVALID_PAYER");

    const merchant_reference = String(body.merchant_reference ?? "").trim();
    if (!/^[A-Za-z0-9_\-.:]{1,64}$/.test(merchant_reference)) {
        fail("merchant_reference requis (1 à 64 caractères : lettres, chiffres, _ - . :)", "INVALID_REFERENCE");
    }

    const operator_code = body.operator === undefined ? undefined : String(body.operator).trim().toUpperCase();
    if (operator_code !== undefined && !/^[A-Z0-9_]{2,30}$/.test(operator_code)) fail("operator invalide", "INVALID_OPERATOR");

    const description = body.description === undefined ? undefined : String(body.description).trim();
    if (description && description.length > 160) fail("description : 160 caractères maximum");
    // U+FFFD = octets non UTF-8 reçus (ex: texte envoyé en Windows-1252) ; l'opérateur
    // rejette alors la demande avec un 400 sans explication : on refuse dès l'entrée.
    if (description && /[�\u0000-\u001F\u007F]/.test(description)) {
        fail("description contient des caractères invalides (le corps doit être encodé en UTF-8)", "INVALID_ENCODING");
    }

    let metadata: Record<string, unknown> | undefined;
    if (body.metadata !== undefined) {
        if (typeof body.metadata !== "object" || body.metadata === null || Array.isArray(body.metadata)) {
            fail("metadata doit être un objet");
        }
        if (Buffer.byteLength(JSON.stringify(body.metadata)) > MAX_METADATA_BYTES) {
            fail(`metadata : ${MAX_METADATA_BYTES} octets maximum`);
        }
        metadata = body.metadata;
    }

    return { amount, currency, payer_msisdn, payer_first_name, payer_last_name, payer_email, operator_code, merchant_reference, description, metadata };
}
