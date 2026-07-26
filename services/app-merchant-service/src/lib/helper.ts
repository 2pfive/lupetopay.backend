import { CreateMerchantAppDTO, UpdateMerchantAppDTO } from "../types";
import { AppError, createApiResponse, logger } from "@app/shared";
import { Response } from "express";

export function validateCreateMerchantApp(data: CreateMerchantAppDTO) {
    const errors: string[] = [];

    //  Champs obligatoires
    if (!data.workspace_id) errors.push("workspace_id est requis");
    if (!data.created_by) errors.push("created_by est requis");
    if (!data.name) errors.push("name est requis");

    //  contraintes de taille
    if (data.name && data.name.length > 50) {
        errors.push("name ne doit pas dépasser 50 caractères");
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

export function validateUpdateMerchantApp(data: UpdateMerchantAppDTO) {
    const errors: string[] = [];

    if (data.name && data.name.length > 50) {
        errors.push("name ne doit pas dépasser 50 caractères");
    }

    if (data.callback_url && !isValidUrl(data.callback_url)) {
        errors.push("callback_url invalide");
    }

    if (data.webhook_url && !isValidUrl(data.webhook_url)) {
        errors.push("webhook_url invalide");
    }

    if (data.currency && data.currency.length > 8) {
        errors.push("currency invalide");
    }

    if (data.country_code && data.country_code.length > 5) {
        errors.push("country_code invalide");
    }

    if (errors.length > 0) {
        throw new AppError(`VALIDATION_ERROR : ${errors.join(", ")}`, 400);
    }

    return true;
}

export function isValidUrl(url: string): boolean {
    try {
        new URL(url);
        return true;
    } catch {
        return false;
    }
}

export const handleApiResponseError = (error: any, res: Response) => {
    logger.error(JSON.stringify(error))
    if (error instanceof AppError) {
        return res.status(error.statusCode).json(
            createApiResponse(false, null, error.message, undefined, error.name)
        );
    }
    return res.status(500).json(createApiResponse(false, null, "Internal server error"));
}
