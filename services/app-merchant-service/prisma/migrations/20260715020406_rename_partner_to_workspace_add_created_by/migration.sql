/*
  Warnings:

  - You are about to drop the column `partner_id` on the `merchant_applications` table. All the data in the column will be lost.
  - Added the required column `created_by` to the `merchant_applications` table without a default value. This is not possible if the table is not empty.
  - Added the required column `workspace_id` to the `merchant_applications` table without a default value. This is not possible if the table is not empty.

*/
-- DropIndex
DROP INDEX "idx_app_partener";

-- AlterTable
ALTER TABLE "merchant_applications" DROP COLUMN "partner_id",
ADD COLUMN     "created_by" UUID NOT NULL,
ADD COLUMN     "workspace_id" UUID NOT NULL;

-- CreateIndex
CREATE INDEX "idx_app_workspace" ON "merchant_applications"("workspace_id");
