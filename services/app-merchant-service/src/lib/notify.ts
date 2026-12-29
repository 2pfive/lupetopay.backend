import axios from "axios";
import { logger } from "@app/shared";
import { config } from "../config/config";

export interface WorkspaceNotification {
    workspace_id: string;
    category: "PRODUCTION_REQUEST" | "APP_DELETION";
    title: string;
    message: string;
    link?: string;
    recipients?: string[];
}

/** Une notification perdue ne doit jamais faire échouer l'opération qui l'a déclenchée. */
export async function notifyWorkspace(notification: WorkspaceNotification) {
    try {
        await axios.post(`${config.notification_service_url}/internal/notifications`, notification, {
            timeout: 10_000,
            headers: { "x-service-secret": config.internal_service_secret },
        });
    } catch (error: any) {
        logger.error("Notification non envoyée", { title: notification.title, message: error.message });
    }
}
