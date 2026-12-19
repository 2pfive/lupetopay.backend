/*
  Warnings:

  - Changed the type of `environment` on the `api_keys` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.

*/
-- CreateEnum
CREATE TYPE "environment_type" AS ENUM ('SANDBOX', 'PRODUCTION');

-- AlterTable
ALTER TABLE "api_keys" DROP COLUMN "environment",
ADD COLUMN     "environment" "environment_type" NOT NULL;
