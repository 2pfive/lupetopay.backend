import axios from "axios";
import { config } from "../lib/config";

export interface DirectoryAccount { firstname: string; lastname: string; email: string }
export interface DirectoryWorkspace { name: string; code: string }

/**
 * Noms des comptes et des workspaces cités par les dossiers KYC (auth-service). Un échec
 * n'empêche pas d'afficher les dossiers : les noms manquent simplement.
 */
export async function lookupDirectory(accountIds: string[], workspaceIds: string[]) {
    const empty = { accounts: {} as Record<string, DirectoryAccount>, workspaces: {} as Record<string, DirectoryWorkspace> };
    if (!accountIds.length && !workspaceIds.length) return empty;
    try {
        const response = await axios.post(`${config.authServiceUrl}/internal/lookup`,
            { account_ids: accountIds, workspace_ids: workspaceIds },
            { timeout: 10_000, headers: { "x-service-secret": config.internalServiceSecret } });
        return { ...empty, ...(response.data?.data ?? {}) };
    } catch (error: any) {
        console.error("Annuaire indisponible :", error.message);
        return empty;
    }
}


/**
 * Identifiants des comptes et workspaces dont le nom correspond à la recherche (auth-service).
 * Un échec limite la recherche aux champs du dossier.
 */
export async function searchDirectory(q: string): Promise<{ account_ids: string[]; workspace_ids: string[] }> {
    try {
        const response = await axios.post(`${config.authServiceUrl}/internal/search`, { q },
            { timeout: 10_000, headers: { "x-service-secret": config.internalServiceSecret } });
        return response.data.data;
    } catch (error: any) {
        console.error("Recherche dans l'annuaire indisponible :", error.message);
        return { account_ids: [], workspace_ids: [] };
    }
}
