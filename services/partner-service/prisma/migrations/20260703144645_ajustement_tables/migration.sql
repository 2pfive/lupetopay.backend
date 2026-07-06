/*
  Warnings:

  - The values [DOCUMENTS,IDENTITY,RISK_CHECK,APPROVAL] on the enum `KYCStep` will be removed. If these variants are still used in the database, this will fail.
  - You are about to drop the column `merchant_id` on the `DemandeMarchande` table. All the data in the column will be lost.
  - You are about to drop the column `retry_count` on the `KYCProfile` table. All the data in the column will be lost.
  - You are about to drop the column `statut_compte` on the `ProfilMerchant` table. All the data in the column will be lost.
  - Added the required column `kyc_id` to the `DemandeMarchande` table without a default value. This is not possible if the table is not empty.

*/
-- AlterEnum
BEGIN;
CREATE TYPE "KYCStep_new" AS ENUM ('DOCUMENT_COLLECTION', 'DOCUMENT_VERIFICATION', 'COMPLIANCE_REVIEW', 'FINAL_DECISION');
ALTER TABLE "public"."KYCProfile" ALTER COLUMN "step" DROP DEFAULT;
ALTER TABLE "KYCProfile" ALTER COLUMN "step" TYPE "KYCStep_new" USING ("step"::text::"KYCStep_new");
ALTER TYPE "KYCStep" RENAME TO "KYCStep_old";
ALTER TYPE "KYCStep_new" RENAME TO "KYCStep";
DROP TYPE "public"."KYCStep_old";
ALTER TABLE "KYCProfile" ALTER COLUMN "step" SET DEFAULT 'DOCUMENT_COLLECTION';
COMMIT;

-- DropForeignKey
ALTER TABLE "DemandeMarchande" DROP CONSTRAINT "DemandeMarchande_merchant_id_fkey";

-- AlterTable
ALTER TABLE "DemandeMarchande" DROP COLUMN "merchant_id",
ADD COLUMN     "kyc_id" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "KYCProfile" DROP COLUMN "retry_count",
ALTER COLUMN "step" SET DEFAULT 'DOCUMENT_COLLECTION';

-- AlterTable
ALTER TABLE "ProfilMerchant" DROP COLUMN "statut_compte";

-- AddForeignKey
ALTER TABLE "DemandeMarchande" ADD CONSTRAINT "DemandeMarchande_kyc_id_fkey" FOREIGN KEY ("kyc_id") REFERENCES "KYCProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
