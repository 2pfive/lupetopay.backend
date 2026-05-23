import { CreateMerchantAppDTO } from "../types";
import { AppError } from "@app/shared";
import { environment_type, status_app } from "../generated/prisma/enums";

export function validateCreateMerchantApp(data: CreateMerchantAppDTO) {
    const errors: string[] = [];

    //  Champs obligatoires
    if (!data.partener_id) errors.push("partner_id est requis");
    if (!data.name) errors.push("name est requis");
    if (!data.code) errors.push("code est requis");

    //  contraintes de taille
    if (data.name && data.name.length > 50) {
        errors.push("name ne doit pas dépasser 50 caractères");
    }

    if (data.code && data.code.length > 15) {
        errors.push("code ne doit pas dépasser 15 caractères");
    }

    //  environment validation
    if (
        data.environment &&
        !Object.values(environment_type).includes(data.environment)
    ) {
        errors.push("environment invalide");
    }

    //  status validation
    if (
        data.status &&
        !Object.values(status_app).includes(data.status)
    ) {
        errors.push("status invalide");
    }

    //  URL validation simple
    if (data.callback_url && !isValidUrl(data.callback_url)) {
        errors.push("callback_url invalide");
    }

    if (data.webhook_url && !isValidUrl(data.webhook_url)) {
        errors.push("webhook_url invalide");
    }

    // currency basic check
    if (data.currency && data.currency.length > 8) {
        errors.push("currency invalide");
    }

    // country code
    if (data.country_code && data.country_code.length > 5) {
        errors.push("country_code invalide");
    }

    if (errors.length > 0) {
        throw new AppError(`VALIDATION_ERROR : ${errors.join(", ")}`, 400);
    }

    return true;
}


function isValidUrl(url: string): boolean {
    try {
        new URL(url);
        return true;
    } catch {
        return false;
    }
}