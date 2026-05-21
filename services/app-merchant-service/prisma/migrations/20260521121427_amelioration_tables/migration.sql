-- AlterTable
ALTER TABLE "audit_logs" ADD COLUMN     "application_id" UUID,
ALTER COLUMN "old_value" DROP NOT NULL,
ALTER COLUMN "new_values" DROP NOT NULL,
ALTER COLUMN "ip_address" DROP NOT NULL,
ALTER COLUMN "user_agent" DROP NOT NULL,
ALTER COLUMN "user_agent" SET DATA TYPE TEXT;

-- CreateIndex
CREATE INDEX "audit_logs_application_id_idx" ON "audit_logs"("application_id");

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "merchant_applications"("id") ON DELETE SET NULL ON UPDATE CASCADE;
