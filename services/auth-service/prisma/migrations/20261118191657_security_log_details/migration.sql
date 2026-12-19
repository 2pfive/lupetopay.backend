-- AlterTable
ALTER TABLE "security_logs" ADD COLUMN     "details" JSONB;

-- CreateIndex
CREATE INDEX "security_logs_created_at_idx" ON "security_logs"("created_at");

-- CreateIndex
CREATE INDEX "security_logs_action_idx" ON "security_logs"("action");
