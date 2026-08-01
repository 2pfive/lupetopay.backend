/*
  Warnings:

  - Added the required column `credential_name` to the `api_keys` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "api_keys" ADD COLUMN     "credential_name" TEXT NOT NULL,
ADD COLUMN     "last_usage" TIMESTAMP(3);
