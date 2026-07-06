/*
  Warnings:

  - You are about to drop the column `document_type` on the `KycRequirement` table. All the data in the column will be lost.
  - You are about to drop the column `required` on the `KycRequirement` table. All the data in the column will be lost.
  - Added the required column `type` to the `KycRequirement` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "RequirementType" AS ENUM ('DOCUMENT_ONLY', 'TEXT_ONLY', 'HYBRID');

-- AlterTable
ALTER TABLE "KYCRequirementSubmission" ADD COLUMN     "json_value" JSONB,
ADD COLUMN     "text_value" TEXT;

-- AlterTable
ALTER TABLE "KycRequirement" DROP COLUMN "document_type",
DROP COLUMN "required",
ADD COLUMN     "allow_documents" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "allow_json" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "allow_text" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "document_types" "DocumentType"[],
ADD COLUMN     "is_required" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "type" "RequirementType" NOT NULL;
