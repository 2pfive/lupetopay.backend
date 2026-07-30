import { environment_type, status_app, performed_type } from "../generated/prisma/enums";

export interface AuditContext {
    performed_by: string;
    performed_type?: performed_type;
    ip_address?: string;
    user_agent?: string;
}

export interface CreateMerchantAppDTO {
    workspace_id: string;
    created_by: string;
    name: string;
    description?: string;
    environment?: environment_type;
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
    callback_url?: string;
    webhook_url?: string;
    timeout_seconds?: number;
    country_code?: string;
    currency?: string;
    logo_url?: string;
}

export interface ListApplicationsQuery {
    workspace_id?: string;
    status?: status_app;
    environment?: environment_type;
    name?: string;
    code?: string;
    created_by?: string;
    created_from?: Date;
    created_to?: Date;
    page?: number;
    page_size?: number;
}

export interface ApplicationConfigurationStatus {
    ready: boolean;
    errors: string[];
}

export interface CreateRedirectUrlDTO {
    url: string;
    type?: string;
}

export interface CreateIpWhitelistDTO {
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
    workspace_id: string;
    created_by: string;
    name: string;
    code: string;
    description?: string | null;
    environment: string | null;
    status: string | null;
    callback_url?: string | null;
    webhook_url?: string | null;
    timeout_seconds?: number | null;
    country_code?: string | null;
    currency?: string | null;
    logo_url?: string | null;
    created_at?: Date | null;
    updated_at?: Date | null;
}
