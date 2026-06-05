/*
  Warnings:

  - You are about to drop the `Merchant` table. If the table is not empty, all the data it contains will be lost.

*/
-- CreateEnum
CREATE TYPE "DemandeStatut" AS ENUM ('INITIEE', 'EN_ATTENTE', 'VALIDEE', 'REJETEE');

-- DropForeignKey
ALTER TABLE "KYCProfile" DROP CONSTRAINT "KYCProfile_merchantId_fkey";

-- DropForeignKey
ALTER TABLE "MerchantRequest" DROP CONSTRAINT "MerchantRequest_merchantId_fkey";

-- DropTable
DROP TABLE "Merchant";

-- CreateTable
CREATE TABLE "ProfilMerchant" (
    "id" TEXT NOT NULL,
    "clientApiId" TEXT NOT NULL,
    "raisonSociale" TEXT NOT NULL,
    "secteurActivite" TEXT NOT NULL,
    "adresse" TEXT NOT NULL,
    "pays" TEXT NOT NULL,
    "statutCompte" "MerchantStatus" NOT NULL DEFAULT 'PENDING',
    "dateActivation" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProfilMerchant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DemandeMarchande" (
    "id" TEXT NOT NULL,
    "profilMerchantId" TEXT NOT NULL,
    "statut" "DemandeStatut" NOT NULL DEFAULT 'INITIEE',
    "commentaire" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DemandeMarchande_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ProfilMerchant_clientApiId_key" ON "ProfilMerchant"("clientApiId");

-- AddForeignKey
ALTER TABLE "DemandeMarchande" ADD CONSTRAINT "DemandeMarchande_profilMerchantId_fkey" FOREIGN KEY ("profilMerchantId") REFERENCES "ProfilMerchant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MerchantRequest" ADD CONSTRAINT "MerchantRequest_merchantId_fkey" FOREIGN KEY ("merchantId") REFERENCES "ProfilMerchant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KYCProfile" ADD CONSTRAINT "KYCProfile_merchantId_fkey" FOREIGN KEY ("merchantId") REFERENCES "ProfilMerchant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
