-- AlterTable
ALTER TABLE "KycRequirement" ADD COLUMN     "code" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "KycRequirement_code_key" ON "KycRequirement"("code");

