-- CreateTable
CREATE TABLE "client_activity_logs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "account_id" UUID,
    "workspace_id" UUID,
    "action" TEXT NOT NULL,
    "ip_address" TEXT,
    "user_agent" TEXT,
    "details" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "client_activity_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "client_activity_logs_workspace_id_created_at_idx" ON "client_activity_logs"("workspace_id", "created_at");

-- CreateIndex
CREATE INDEX "client_activity_logs_account_id_created_at_idx" ON "client_activity_logs"("account_id", "created_at");

-- CreateIndex
CREATE INDEX "client_activity_logs_action_idx" ON "client_activity_logs"("action");

-- Reprise de l'historique : les événements des comptes marchands quittent security_logs.
-- Le workspace est retrouvé via le contexte de l'événement, sinon via le compte (propriétaire ou membre).
INSERT INTO "client_activity_logs" ("id", "account_id", "workspace_id", "action", "ip_address", "user_agent", "details", "created_at")
SELECT
    sl."id",
    CASE WHEN sl."account_id" ~* '^[0-9a-f-]{36}$' THEN sl."account_id"::uuid END,
    COALESCE(
        CASE WHEN sl."details"->>'workspace_id' ~* '^[0-9a-f-]{36}$' THEN (sl."details"->>'workspace_id')::uuid END,
        (SELECT w."id" FROM "Workspace" w WHERE sl."account_id" ~* '^[0-9a-f-]{36}$' AND w."owner_id" = sl."account_id"::uuid LIMIT 1),
        (SELECT wm."workspace_id" FROM "workspace_members" wm WHERE sl."account_id" ~* '^[0-9a-f-]{36}$' AND wm."account_id" = sl."account_id"::uuid LIMIT 1)
    ),
    sl."action",
    sl."ip_address",
    sl."user_agent",
    sl."details",
    sl."created_at"
FROM "security_logs" sl
WHERE sl."account_type" = 'client';

DELETE FROM "security_logs" WHERE "account_type" = 'client';
