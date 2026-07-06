/*
  Warnings:

  - You are about to drop the column `failure_reason` on the `DemandeMarchande` table. All the data in the column will be lost.

*/
-- CreateEnum
CREATE TYPE "DemandeAction" AS ENUM ('CREATED', 'REVIEW_STARTED', 'REQUEST_APPROVED', 'REQUEST_REJECTED', 'COMMENT_ADDED', 'KYC_REQUESTED', 'KYC_COMPLETED');

-- AlterTable
ALTER TABLE "DemandeMarchande" DROP COLUMN "failure_reason",
ADD COLUMN     "assigned_admin_id" TEXT;

-- CreateTable
CREATE TABLE "DemandeMarchandeHistory" (
    "id" TEXT NOT NULL,
    "demande_id" TEXT NOT NULL,
    "action" "DemandeAction" NOT NULL,
    "previous_status" "DemandeStatut",
    "new_status" "DemandeStatut" NOT NULL,
    "comment" TEXT,
    "admin_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DemandeMarchandeHistory_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "DemandeMarchandeHistory" ADD CONSTRAINT "DemandeMarchandeHistory_demande_id_fkey" FOREIGN KEY ("demande_id") REFERENCES "DemandeMarchande"("id") ON DELETE CASCADE ON UPDATE CASCADE;
