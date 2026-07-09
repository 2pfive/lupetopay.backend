import { AttemptStatus } from "../generated/prisma/enums";
import { Prisma } from "../generated/prisma/client";

/**
 * Point d'écriture unique pour KYCAttempt : garantit un format de snapshot
 * cohérent pour tout événement métier (soumission, review admin, clôture).
 * Doit toujours être appelé dans la même transaction que la mutation qu'il documente,
 * et AVANT toute écrasement/suppression pour capturer l'état précédent.
 */
export async function snapshotKycAttempt(
    tx: Prisma.TransactionClient,
    params: {
        kyc_id: string;
        status?: AttemptStatus;
        error_reason?: string | null;
        snapshot: Record<string, any>;
    }
) {
    return tx.kYCAttempt.create({
        data: {
            kyc_id: params.kyc_id,
            status: params.status ?? AttemptStatus.SUCCESS,
            error_reason: params.error_reason ?? null,
            snapshot: params.snapshot
        }
    });
}
