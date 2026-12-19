-- Un compte peut posséder plusieurs workspaces et se souvient du dernier utilisé.
DROP INDEX "Workspace_owner_id_key";
CREATE INDEX "Workspace_owner_id_idx" ON "Workspace"("owner_id");

ALTER TABLE "client_accounts" ADD COLUMN "last_workspace_id" UUID;
