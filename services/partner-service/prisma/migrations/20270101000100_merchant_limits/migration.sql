-- Limites par défaut portées par le profil KYC (valeurs du particulier, puis celles de l'entreprise).
ALTER TABLE "KycPolicy"
    ADD COLUMN "max_production_apps" INTEGER NOT NULL DEFAULT 1,
    ADD COLUMN "max_whitelist_ips" INTEGER NOT NULL DEFAULT 3,
    ADD COLUMN "min_cidr_prefix" INTEGER NOT NULL DEFAULT 32;

UPDATE "KycPolicy" SET "max_production_apps" = 5, "max_whitelist_ips" = 10, "min_cidr_prefix" = 28 WHERE "type" = 'COMPANY';

-- Limites accordées à la validation de la demande marchande.
ALTER TABLE "DemandeMarchande"
    ADD COLUMN "max_production_apps" INTEGER,
    ADD COLUMN "max_whitelist_ips" INTEGER,
    ADD COLUMN "min_cidr_prefix" INTEGER;

-- Demandes déjà validées : elles reçoivent les limites de leur type de profil.
UPDATE "DemandeMarchande" d SET
    "max_production_apps" = CASE WHEN k."type" = 'COMPANY' THEN 5 ELSE 1 END,
    "max_whitelist_ips" = CASE WHEN k."type" = 'COMPANY' THEN 10 ELSE 3 END,
    "min_cidr_prefix" = CASE WHEN k."type" = 'COMPANY' THEN 28 ELSE 32 END
FROM "KYCProfile" k WHERE k."id" = d."kyc_id" AND d."status" = 'VALIDEE';

ALTER TABLE "DemandeMarchandeHistory" ADD COLUMN "details" JSONB;
ALTER TYPE "DemandeAction" ADD VALUE 'LIMITS_UPDATED';
