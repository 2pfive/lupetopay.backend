-- CreateEnum
CREATE TYPE "MerchantStatus" AS ENUM ('PENDING', 'ACTIVE', 'SUSPENDED', 'REJECTED');

-- CreateEnum
CREATE TYPE "DemandeStatut" AS ENUM ('INITIEE', 'EN_ATTENTE', 'VALIDEE', 'REJETEE');

-- CreateEnum
CREATE TYPE "KYCStatus" AS ENUM ('PENDING', 'IN_REVIEW', 'VALIDATED', 'REJECTED');

-- CreateEnum
CREATE TYPE "ProfileType" AS ENUM ('INDIVIDUAL', 'COMPANY');

-- CreateEnum
CREATE TYPE "KYCStep" AS ENUM ('DOCUMENTS', 'IDENTITY', 'RISK_CHECK', 'APPROVAL');

-- CreateEnum
CREATE TYPE "AttemptStatus" AS ENUM ('SUCCESS', 'FAILED');

-- CreateEnum
CREATE TYPE "DocumentType" AS ENUM ('ID_CARD', 'SELFIE', 'PROOF_OF_ADDRESS', 'RCCM', 'TAX_ID', 'ARTICLES_OF_ASSOCIATION', 'UBO_DECLARATION');

-- CreateTable
CREATE TABLE "ProfilMerchant" (
    "id" TEXT NOT NULL,
    "client_api_id" TEXT NOT NULL,
    "raison_sociale" TEXT NOT NULL,
    "secteur_activite" TEXT NOT NULL,
    "adresse" TEXT NOT NULL,
    "pays" TEXT NOT NULL,
    "statut_compte" "MerchantStatus" NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProfilMerchant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KYCProfile" (
    "id" TEXT NOT NULL,
    "merchant_id" TEXT NOT NULL,
    "type" "ProfileType" NOT NULL,
    "status" "KYCStatus" NOT NULL DEFAULT 'PENDING',
    "policy_id" TEXT,
    "step" "KYCStep" NOT NULL DEFAULT 'DOCUMENTS',
    "retry_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "KYCProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KYCAttempt" (
    "id" TEXT NOT NULL,
    "kyc_id" TEXT NOT NULL,
    "status" "AttemptStatus" NOT NULL,
    "error_reason" TEXT,
    "snapshot" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "KYCAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KYCDocument" (
    "id" TEXT NOT NULL,
    "kyc_id" TEXT NOT NULL,
    "type" "DocumentType" NOT NULL,
    "data" JSONB NOT NULL,
    "status" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "KYCDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DemandeMarchande" (
    "id" TEXT NOT NULL,
    "merchant_id" TEXT NOT NULL,
    "status" "DemandeStatut" NOT NULL DEFAULT 'INITIEE',
    "failure_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DemandeMarchande_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KycPolicy" (
    "id" TEXT NOT NULL,
    "type" "ProfileType" NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "KycPolicy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KycRequirement" (
    "id" TEXT NOT NULL,
    "policy_id" TEXT NOT NULL,
    "document_type" "DocumentType" NOT NULL,
    "required" BOOLEAN NOT NULL DEFAULT true,
    "label" TEXT NOT NULL,
    "validation_config" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "KycRequirement_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ProfilMerchant_client_api_id_key" ON "ProfilMerchant"("client_api_id");

-- CreateIndex
CREATE UNIQUE INDEX "KYCProfile_merchant_id_key" ON "KYCProfile"("merchant_id");

-- AddForeignKey
ALTER TABLE "KYCProfile" ADD CONSTRAINT "KYCProfile_merchant_id_fkey" FOREIGN KEY ("merchant_id") REFERENCES "ProfilMerchant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KYCProfile" ADD CONSTRAINT "KYCProfile_policy_id_fkey" FOREIGN KEY ("policy_id") REFERENCES "KycPolicy"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KYCAttempt" ADD CONSTRAINT "KYCAttempt_kyc_id_fkey" FOREIGN KEY ("kyc_id") REFERENCES "KYCProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KYCDocument" ADD CONSTRAINT "KYCDocument_kyc_id_fkey" FOREIGN KEY ("kyc_id") REFERENCES "KYCProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DemandeMarchande" ADD CONSTRAINT "DemandeMarchande_merchant_id_fkey" FOREIGN KEY ("merchant_id") REFERENCES "ProfilMerchant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KycRequirement" ADD CONSTRAINT "KycRequirement_policy_id_fkey" FOREIGN KEY ("policy_id") REFERENCES "KycPolicy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
