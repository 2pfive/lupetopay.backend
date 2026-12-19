CREATE TABLE "production_requests" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "application_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "requested_by" UUID NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "comment" TEXT,
    "decided_by" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decided_at" TIMESTAMPTZ(6),
    CONSTRAINT "production_requests_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "production_requests_workspace_id_status_idx" ON "production_requests"("workspace_id", "status");

ALTER TABLE "production_requests" ADD CONSTRAINT "production_requests_application_id_fkey"
    FOREIGN KEY ("application_id") REFERENCES "merchant_applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;
