/** Catégories et partage par défaut avec les membres du workspace. */
export const CATEGORIES = {
    PRODUCTION_REQUEST: { label: "Demandes de mise en production", shared: false },
    APP_DELETION: { label: "Suppression d'applications", shared: true },
    KYC: { label: "Dossier marchand et KYC", shared: false },
    PAYMENT: { label: "Paiements", shared: false },
} as const;

export type Category = keyof typeof CATEGORIES;

export const isCategory = (value: string): value is Category => value in CATEGORIES;
