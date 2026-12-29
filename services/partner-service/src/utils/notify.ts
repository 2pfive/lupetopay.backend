import axios from "axios";
import { config } from "../lib/config";
import { prisma } from "../lib/prisma.client";

/**
 * Notifie le workspace du marchand d'un événement sur son dossier KYC. Ne lève jamais :
 * une notification perdue ne doit pas faire échouer la soumission ou la décision.
 */
export async function notifyKyc(kycId: string, title: string, message: string) {
    try {
        const kyc = await prisma.kYCProfile.findUnique({
            where: { id: kycId },
            select: { merchant: { select: { workspace_id: true } } },
        });
        const workspaceId = kyc?.merchant.workspace_id;
        if (!workspaceId) return;

        await axios.post(`${config.notificationServiceUrl}/internal/notifications`, {
            workspace_id: workspaceId,
            category: "KYC",
            title,
            message,
            link: "/dashboard/notifications",
        }, {
            timeout: 10_000,
            headers: { "x-service-secret": config.internalServiceSecret },
        });
    } catch (error: any) {
        console.error("Notification KYC non envoyée :", error.message);
    }
}
