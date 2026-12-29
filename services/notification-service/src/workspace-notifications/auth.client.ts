import axios from "axios";
import { services } from "../config";
import { HttpError } from "./http-error";

export interface WorkspaceContext {
    name: string;
    owner_id: string;
    /** Propriétaire compris. */
    member_ids: string[];
    accounts: { id: string; email: string; firstname: string; lastname: string; status: string }[];
}

/**
 * Ce que le notification-service a besoin de savoir d'un workspace (propriétaire, membres, adresses
 * e-mail). Ces données appartiennent à l'auth-service : on les lui demande, on ne les copie pas.
 */
export async function getWorkspaceContext(workspaceId: string): Promise<WorkspaceContext> {
    try {
        const { data } = await axios.get(`${services.authUrl}/internal/workspaces/${encodeURIComponent(workspaceId)}/notification-context`, {
            timeout: 10_000,
            headers: { "x-service-secret": services.internalSecret },
        });
        return data.data as WorkspaceContext;
    } catch (error: any) {
        if (error.response?.status === 404) throw new HttpError("Workspace introuvable", 404);
        throw new HttpError("Service d'authentification indisponible", 502);
    }
}
