import { AppError } from "@app/shared";
import type { CollectionProvider } from "./provider.types";
import { MomoCollectionProvider } from "./mtn-momo/momo-collection.provider";

/**
 * Connecteurs implémentés, par code opérateur.
 * Ajouter un opérateur = implémenter CollectionProvider puis l'enregistrer ici.
 */
const providers: Record<string, CollectionProvider> = {
    MTN_CG: new MomoCollectionProvider(),
};

export function getCollectionProvider(operatorCode: string): CollectionProvider {
    const provider = providers[operatorCode];
    if (!provider) {
        throw new AppError(`Aucun connecteur disponible pour l'opérateur ${operatorCode}`, 422, "OPERATOR_NOT_SUPPORTED");
    }
    return provider;
}

export function hasCollectionProvider(operatorCode: string): boolean {
    return operatorCode in providers;
}
