-- AlterTable
ALTER TABLE "payments" ADD COLUMN     "payer_email" VARCHAR(120),
ADD COLUMN     "payer_first_name" VARCHAR(60),
ADD COLUMN     "payer_last_name" VARCHAR(60);
