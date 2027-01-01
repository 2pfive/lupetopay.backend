import axios from "axios";
import { logger } from "@app/shared";
import { config } from "../config/config";

type Named = Record<string, { name: string }>;

async function lookup(url: string, body: Record<string, string[]>, key: string): Promise<Named> {
    try {
        const response = await axios.post(`${url}/internal/lookup`, body, {
            timeout: 5_000,
            headers: { "x-service-secret": config.internal_service_secret },
        });
        return response.data?.data?.[key] ?? {};
    } catch (error) {
        logger.error(`Noms indisponibles (${key})`, { message: (error as Error).message });
        return {};
    }
}

/**
 * Ajoute à chaque paiement le nom de son workspace et de son application (console d'administration).
 * Un service indisponible n'empêche pas d'afficher les transactions : le nom vaut alors null.
 */
export async function withNames<T extends { workspace_id: string; application_id: string }>(payments: T[]) {
    if (!payments.length) return [];
    const unique = (ids: string[]) => [...new Set(ids)];
    const [workspaces, applications] = await Promise.all([
        lookup(config.auth_service_url, { workspace_ids: unique(payments.map((p) => p.workspace_id)) }, "workspaces"),
        lookup(config.app_merchant_service_url, { application_ids: unique(payments.map((p) => p.application_id)) }, "applications"),
    ]);
    return payments.map((payment) => ({
        ...payment,
        workspace_name: workspaces[payment.workspace_id]?.name ?? null,
        application_name: applications[payment.application_id]?.name ?? null,
    }));
}
