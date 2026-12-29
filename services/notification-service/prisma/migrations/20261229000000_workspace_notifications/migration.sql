CREATE TABLE "workspace_notifications" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "category" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "link" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "workspace_notifications_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "notification_recipients" (
    "notification_id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "read_at" TIMESTAMP(3),
    CONSTRAINT "notification_recipients_pkey" PRIMARY KEY ("notification_id","account_id")
);

CREATE TABLE "notification_settings" (
    "workspace_id" UUID NOT NULL,
    "category" TEXT NOT NULL,
    "shared" BOOLEAN NOT NULL,
    CONSTRAINT "notification_settings_pkey" PRIMARY KEY ("workspace_id","category")
);

CREATE INDEX "workspace_notifications_workspace_id_created_at_idx" ON "workspace_notifications"("workspace_id", "created_at");
CREATE INDEX "notification_recipients_account_id_idx" ON "notification_recipients"("account_id");

ALTER TABLE "notification_recipients" ADD CONSTRAINT "notification_recipients_notification_id_fkey"
    FOREIGN KEY ("notification_id") REFERENCES "workspace_notifications"("id") ON DELETE CASCADE ON UPDATE CASCADE;
