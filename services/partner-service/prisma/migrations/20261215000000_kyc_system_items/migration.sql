-- Profils et pièces existants = fournis avec la plateforme (système) ; ceux créés ensuite par un administrateur ne le sont pas.
ALTER TABLE "KycPolicy" ADD COLUMN "is_system" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "KycRequirement" ADD COLUMN "is_system" BOOLEAN NOT NULL DEFAULT false;
UPDATE "KycPolicy" SET "is_system" = true;
UPDATE "KycRequirement" SET "is_system" = true;
