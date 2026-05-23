import { environment_type, status_app, performed_type } from "../generated/prisma/enums";

export interface CreateMerchantAppDTO {
    partener_id: string;
    name: string;
    code: string;
    description?: string;
    environment?: environment_type; // default SANDBOX côté Prisma
    status?: status_app; // default VALIDE
    callback_url?: string;
    webhook_url?: string;
    timeout_seconds?: number;
    country_code?: string;
    currency?: string;
    logo_url?: string;
}

export interface UpdateMerchantAppDTO {
    name?: string;
    description?: string;
    environment?: environment_type;
    status?: status_app;
    callback_url?: string;
    webhook_url?: string;
    timeout_seconds?: number;
    country_code?: string;
    currency?: string;
    logo_url?: string;
}

export interface CreateRedirectUrlDTO {
    app_id: string;
    url: string;
    type?: string;
}

export interface UpdateRedirectUrlDTO {
    url?: string;
    type?: string;
}



export interface CreateIpWhitelistDTO {
    app_id: string;
    ip_address: string;
    label?: string;
}

export interface UpdateIpWhitelistDTO {
    ip_address?: string;
    label?: string;
}


export interface CreateAuditLogDTO {
    action: string;
    performed_by: string;
    performed_type?: performed_type;

    application_id?: string;

    old_value?: any;
    new_values?: any;

    ip_address?: string;
    user_agent?: string;
}

export interface MerchantAppResponseDTO {
    id: string;
    partner_id: string;
    name: string;
    code: string;
    description?: string;
    environment: string;
    status: string;
    callback_url?: string;
    webhook_url?: string;
    timeout_seconds?: number;
    country_code?: string;
    currency?: string;
    logo_url?: string;
    created_at?: Date;
    updated_at?: Date;
}