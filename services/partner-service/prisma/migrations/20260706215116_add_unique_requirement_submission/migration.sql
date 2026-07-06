/*
  Warnings:

  - A unique constraint covering the columns `[kyc_id,requirement_id]` on the table `KYCRequirementSubmission` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateIndex
CREATE UNIQUE INDEX "KYCRequirementSubmission_kyc_id_requirement_id_key" ON "KYCRequirementSubmission"("kyc_id", "requirement_id");
