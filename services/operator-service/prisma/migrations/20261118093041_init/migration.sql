-- CreateEnum
CREATE TYPE "environment_type" AS ENUM ('SANDBOX', 'PRODUCTION');

-- CreateEnum
CREATE TYPE "collection_status" AS ENUM ('PENDING', 'SUCCESSFUL', 'FAILED', 'EXPIRED');

-- CreateTable
CREATE TABLE "operators" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" VARCHAR(30) NOT NULL,
    "name" VARCHAR(60) NOT NULL,
    "country_code" VARCHAR(2) NOT NULL,
    "dial_code" VARCHAR(5) NOT NULL,
    "currency" VARCHAR(3) NOT NULL,
    "msisdn_prefixes" TEXT[],
    "is_active" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "operators_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "operator_collections" (
    "id" UUID NOT NULL,
    "payment_id" UUID NOT NULL,
    "operator_id" UUID NOT NULL,
    "environment" "environment_type" NOT NULL,
    "amount" VARCHAR(20) NOT NULL,
    "currency" VARCHAR(3) NOT NULL,
    "operator_currency" VARCHAR(3) NOT NULL,
    "payer_msisdn" VARCHAR(20) NOT NULL,
    "status" "collection_status" NOT NULL DEFAULT 'PENDING',
    "provider_status" VARCHAR(30),
    "provider_transaction_id" VARCHAR(64),
    "failure_reason" TEXT,
    "last_checked_at" TIMESTAMPTZ(6),
    "completed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "operator_collections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "operator_collection_events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "collection_id" UUID NOT NULL,
    "type" VARCHAR(30) NOT NULL,
    "http_status" INTEGER,
    "payload" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "operator_collection_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "operators_code_key" ON "operators"("code");

-- CreateIndex
CREATE UNIQUE INDEX "operator_collections_payment_id_key" ON "operator_collections"("payment_id");

-- CreateIndex
CREATE INDEX "operator_collections_status_created_at_idx" ON "operator_collections"("status", "created_at");

-- CreateIndex
CREATE INDEX "operator_collection_events_collection_id_idx" ON "operator_collection_events"("collection_id");

-- AddForeignKey
ALTER TABLE "operator_collections" ADD CONSTRAINT "operator_collections_operator_id_fkey" FOREIGN KEY ("operator_id") REFERENCES "operators"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "operator_collection_events" ADD CONSTRAINT "operator_collection_events_collection_id_fkey" FOREIGN KEY ("collection_id") REFERENCES "operator_collections"("id") ON DELETE CASCADE ON UPDATE CASCADE;
