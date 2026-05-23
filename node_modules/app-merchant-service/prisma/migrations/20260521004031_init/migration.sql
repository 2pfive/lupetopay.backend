-- CreateEnum
CREATE TYPE "environment_type" AS ENUM ('SANDBOX', 'PRODUCTION');

-- CreateEnum
CREATE TYPE "status_app" AS ENUM ('VALIDE', 'SUSPENDED', 'DISABLED');

-- CreateEnum
CREATE TYPE "performed_type" AS ENUM ('ADMIN', 'CLIENT', 'SYSTEM');

-- CreateTable
CREATE TABLE "merchant_applications" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "partner_id" UUID NOT NULL,
    "name" VARCHAR(50) NOT NULL,
    "code" VARCHAR(15) NOT NULL,
    "description" TEXT,
    "environment" "environment_type" DEFAULT 'SANDBOX',
    "status" "status_app" DEFAULT 'VALIDE',
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3),
    "callback_url" TEXT,
    "webhook_url" TEXT,
    "timeout_seconds" INTEGER DEFAULT 30,
    "country_code" VARCHAR(5) DEFAULT 'CG',
    "currency" VARCHAR(8) DEFAULT 'XAF',
    "logo_url" TEXT,

    CONSTRAINT "merchant_applications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "redirect_urls" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "url" TEXT NOT NULL,
    "app_id" UUID NOT NULL,

    CONSTRAINT "redirect_urls_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ip_whitelists" (
    "_id" SERIAL NOT NULL,
    "ip_address" TEXT NOT NULL,
    "app_id" UUID NOT NULL,
    "label" VARCHAR(50),
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3),

    CONSTRAINT "ip_whitelists_pkey" PRIMARY KEY ("_id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "_id" SERIAL NOT NULL,
    "action" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "performed_by" TEXT NOT NULL,
    "performed_type" "performed_type" NOT NULL DEFAULT 'CLIENT',
    "old_value" JSONB NOT NULL,
    "new_values" JSONB NOT NULL,
    "ip_address" TEXT NOT NULL,
    "user_agent" JSONB NOT NULL,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "merchant_applications_code_key" ON "merchant_applications"("code");

-- CreateIndex
CREATE INDEX "idx_app_partener" ON "merchant_applications"("partner_id");

-- CreateIndex
CREATE INDEX "idx_app_url" ON "redirect_urls"("url");

-- CreateIndex
CREATE INDEX "idx_app_whitelists" ON "ip_whitelists"("app_id");

-- AddForeignKey
ALTER TABLE "redirect_urls" ADD CONSTRAINT "fk_app_urls_redirction" FOREIGN KEY ("app_id") REFERENCES "merchant_applications"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "ip_whitelists" ADD CONSTRAINT "fk_app_whitelists" FOREIGN KEY ("app_id") REFERENCES "merchant_applications"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
