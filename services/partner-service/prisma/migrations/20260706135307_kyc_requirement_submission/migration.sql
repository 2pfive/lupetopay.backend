/*
  Warnings:

  - You are about to drop the column `kyc_id` on the `KYCDocument` table. All the data in the column will be lost.
  - You are about to drop the column `status` on the `KYCDocument` table. All the data in the column will be lost.
  - You are about to drop the column `type` on the `KYCDocument` table. All the data in the column will be lost.
  - Added the required column `submission_id` to the `KYCDocument` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "RequirementSubmissionStatus" AS ENUM ('PENDING', 'SUBMITTED', 'APPROVED', 'REJECTED');

-- DropForeignKey
ALTER TABLE "KYCDocument" DROP CONSTRAINT "KYCDocument_kyc_id_fkey";

-- AlterTable
ALTER TABLE "KYCDocument" DROP COLUMN "kyc_id",
DROP COLUMN "status",
DROP COLUMN "type",
ADD COLUMN     "submission_id" TEXT NOT NULL;

-- CreateTable
CREATE TABLE "KYCRequirementSubmission" (
    "id" TEXT NOT NULL,
    "kyc_id" TEXT NOT NULL,
    "requirement_id" TEXT NOT NULL,
    "status" "RequirementSubmissionStatus" NOT NULL DEFAULT 'PENDING',
    "reviewer_comment" TEXT,
    "reviewed_by" TEXT,
    "reviewed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "KYCRequirementSubmission_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "KYCDocument" ADD CONSTRAINT "KYCDocument_submission_id_fkey" FOREIGN KEY ("submission_id") REFERENCES "KYCRequirementSubmission"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KYCRequirementSubmission" ADD CONSTRAINT "KYCRequirementSubmission_kyc_id_fkey" FOREIGN KEY ("kyc_id") REFERENCES "KYCProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KYCRequirementSubmission" ADD CONSTRAINT "KYCRequirementSubmission_requirement_id_fkey" FOREIGN KEY ("requirement_id") REFERENCES "KycRequirement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
