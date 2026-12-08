-- AlterTable
ALTER TABLE "client_accounts" ADD COLUMN     "totp_enabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "totp_enabled_at" TIMESTAMP(3),
ADD COLUMN     "totp_last_step" INTEGER,
ADD COLUMN     "totp_secret" TEXT;

-- AlterTable
ALTER TABLE "refresh_tokens" ADD COLUMN     "ip_address" TEXT,
ADD COLUMN     "user_agent" TEXT;

-- CreateTable
CREATE TABLE "client_recovery_codes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "account_id" UUID NOT NULL,
    "code_hash" TEXT NOT NULL,
    "used_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "client_recovery_codes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "client_recovery_codes_code_hash_key" ON "client_recovery_codes"("code_hash");

-- CreateIndex
CREATE INDEX "client_recovery_codes_account_id_idx" ON "client_recovery_codes"("account_id");

-- CreateIndex
CREATE INDEX "refresh_tokens_account_id_account_type_idx" ON "refresh_tokens"("account_id", "account_type");

-- AddForeignKey
ALTER TABLE "client_recovery_codes" ADD CONSTRAINT "client_recovery_codes_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "client_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
