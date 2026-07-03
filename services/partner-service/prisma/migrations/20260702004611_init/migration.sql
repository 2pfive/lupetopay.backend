-- CreateEnum
CREATE TYPE "MerchantStatus" AS ENUM ('PENDING', 'ACTIVE', 'SUSPENDED', 'REJECTED');

-- CreateEnum
CREATE TYPE "ValidationStatus" AS ENUM ('PENDING', 'VALIDATED', 'REJECTED');

-- CreateEnum
CREATE TYPE "KYCStatus" AS ENUM ('PENDING', 'VALIDATED', 'REJECTED');

-- CreateEnum
CREATE TYPE "DemandeStatut" AS ENUM ('INITIEE', 'EN_ATTENTE', 'PRESELECTIONNEE', 'RETENUE', 'REJETEE');

-- CreateEnum
CREATE TYPE "ProfileType" AS ENUM ('INDIVIDUAL', 'COMPANY');

-- CreateEnum
CREATE TYPE "DocumentType" AS ENUM ('RCCM', 'ID_CARD', 'LICENSE', 'OTHER');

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

-- CreateTable
CREATE TABLE "MerchantRequest" (
    "id" TEXT NOT NULL,
    "merchantId" TEXT NOT NULL,
    "statutValidation" "ValidationStatus" NOT NULL DEFAULT 'PENDING',
    "commentaireValidation" TEXT,
    "validatedBy" TEXT,
    "dateValidation" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MerchantRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KYCProfile" (
    "id" TEXT NOT NULL,
    "merchantId" TEXT NOT NULL,
    "profileType" "ProfileType" NOT NULL,
    "statutKYC" "KYCStatus" NOT NULL DEFAULT 'PENDING',
    "adresseLegale" TEXT NOT NULL,
    "pays" TEXT NOT NULL,
    "dateSoumission" TIMESTAMP(3),
    "dateValidation" TIMESTAMP(3),
    "commentaire" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "KYCProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KYCDocument" (
    "id" TEXT NOT NULL,
    "kycProfileId" TEXT NOT NULL,
    "typeDocument" "DocumentType" NOT NULL,
    "numeroDocument" TEXT NOT NULL,
    "urlDocument" TEXT NOT NULL,
    "format" TEXT NOT NULL,
    "taille" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "KYCDocument_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ProfilMerchant_clientApiId_key" ON "ProfilMerchant"("clientApiId");

-- CreateIndex
CREATE UNIQUE INDEX "KYCProfile_merchantId_key" ON "KYCProfile"("merchantId");

-- AddForeignKey
ALTER TABLE "DemandeMarchande" ADD CONSTRAINT "DemandeMarchande_profilMerchantId_fkey" FOREIGN KEY ("profilMerchantId") REFERENCES "ProfilMerchant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MerchantRequest" ADD CONSTRAINT "MerchantRequest_merchantId_fkey" FOREIGN KEY ("merchantId") REFERENCES "ProfilMerchant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KYCProfile" ADD CONSTRAINT "KYCProfile_merchantId_fkey" FOREIGN KEY ("merchantId") REFERENCES "ProfilMerchant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KYCDocument" ADD CONSTRAINT "KYCDocument_kycProfileId_fkey" FOREIGN KEY ("kycProfileId") REFERENCES "KYCProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
