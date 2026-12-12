CREATE TABLE "application_webhook_secrets" (
    "app_id" UUID NOT NULL,
    "secret" VARCHAR(80) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "rotated_at" TIMESTAMPTZ(6),
    CONSTRAINT "application_webhook_secrets_pkey" PRIMARY KEY ("app_id")
);

ALTER TABLE "application_webhook_secrets" ADD CONSTRAINT "application_webhook_secrets_app_id_fkey"
    FOREIGN KEY ("app_id") REFERENCES "merchant_applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;
