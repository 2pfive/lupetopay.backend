-- AlterTable
ALTER TABLE "operator_collections" ADD COLUMN     "executor" VARCHAR(20) NOT NULL DEFAULT 'DIRECT',
ADD COLUMN     "executor_reference" VARCHAR(64);

-- CreateIndex
CREATE INDEX "operator_collections_executor_reference_idx" ON "operator_collections"("executor_reference");
