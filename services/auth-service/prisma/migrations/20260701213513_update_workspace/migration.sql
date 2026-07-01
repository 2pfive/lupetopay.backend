/*
  Warnings:

  - You are about to drop the `_ClientAccountToWorkspace` table. If the table is not empty, all the data it contains will be lost.
  - A unique constraint covering the columns `[owner_id]` on the table `Workspace` will be added. If there are existing duplicate values, this will fail.

*/
-- DropForeignKey
ALTER TABLE "_ClientAccountToWorkspace" DROP CONSTRAINT "_ClientAccountToWorkspace_A_fkey";

-- DropForeignKey
ALTER TABLE "_ClientAccountToWorkspace" DROP CONSTRAINT "_ClientAccountToWorkspace_B_fkey";

-- AlterTable
ALTER TABLE "Workspace" ALTER COLUMN "code" SET DATA TYPE VARCHAR(20);

-- DropTable
DROP TABLE "_ClientAccountToWorkspace";

-- CreateTable
CREATE TABLE "workspace_members" (
    "workspace_id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "joined_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "workspace_members_pkey" PRIMARY KEY ("workspace_id","account_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Workspace_owner_id_key" ON "Workspace"("owner_id");

-- AddForeignKey
ALTER TABLE "Workspace" ADD CONSTRAINT "Workspace_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "client_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_members" ADD CONSTRAINT "workspace_members_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_members" ADD CONSTRAINT "workspace_members_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "client_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
