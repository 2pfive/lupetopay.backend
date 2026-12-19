-- AlterTable
ALTER TABLE "ProfilMerchant" ADD COLUMN     "workspace_id" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "ProfilMerchant_workspace_id_key" ON "ProfilMerchant"("workspace_id");
