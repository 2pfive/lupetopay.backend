/*
  Warnings:

  - Added the required column `role_id` to the `workspace_invitations` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "workspace_invitations" ADD COLUMN     "role_id" UUID NOT NULL;

-- AlterTable
ALTER TABLE "workspace_members" ADD COLUMN     "role_id" UUID;

-- CreateIndex
CREATE INDEX "workspace_members_account_id_idx" ON "workspace_members"("account_id");

-- CreateIndex
CREATE INDEX "workspace_members_role_id_idx" ON "workspace_members"("role_id");

-- AddForeignKey
ALTER TABLE "workspace_invitations" ADD CONSTRAINT "workspace_invitations_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "client_roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_members" ADD CONSTRAINT "workspace_members_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "client_roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
