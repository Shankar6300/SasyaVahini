-- CreateEnum
CREATE TYPE "SettlementPayoutMode" AS ENUM ('MANUAL_UTR', 'INSTANT_WEBHOOK');

-- CreateEnum
CREATE TYPE "RiskTier" AS ENUM ('PRIME', 'STANDARD', 'DEVELOPING');

-- CreateEnum
CREATE TYPE "CreditApplicationStatus" AS ENUM ('DRAFT', 'FPO_ENDORSED', 'BANK_SUBMITTED', 'APPROVED', 'REJECTED');

-- AlterEnum
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'CREDIT_SCORE_RECALCULATED';
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'CREDIT_APPLICATION_SUBMITTED';
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'CREDIT_APPLICATION_ENDORSED';
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'CREDIT_APPLICATION_REJECTED';
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'SETTLEMENT_INSTANT_PAYOUT';

-- AlterTable
ALTER TABLE "SettlementPaymentRecord" ADD COLUMN IF NOT EXISTS "payoutMode" "SettlementPayoutMode" DEFAULT 'MANUAL_UTR';
ALTER TABLE "SettlementPaymentRecord" ADD COLUMN IF NOT EXISTS "gatewayReferenceId" TEXT;
ALTER TABLE "SettlementPaymentRecord" ADD COLUMN IF NOT EXISTS "webhookVerifiedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE IF NOT EXISTS "FarmerCreditProfile" (
    "id" TEXT NOT NULL,
    "farmerId" TEXT NOT NULL,
    "creditScore" INTEGER NOT NULL DEFAULT 650,
    "riskTier" "RiskTier" NOT NULL DEFAULT 'STANDARD',
    "fulfillmentRatePercent" DECIMAL(5,2) NOT NULL DEFAULT 100.00,
    "gradeAConsistencyPercent" DECIMAL(5,2) NOT NULL DEFAULT 0.00,
    "totalSettledVolumeKg" DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    "totalSettledValueInr" DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    "eligibleCreditLimitInr" DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    "lastCalculatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FarmerCreditProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "CreditApplication" (
    "id" TEXT NOT NULL,
    "farmerId" TEXT NOT NULL,
    "fpoId" TEXT NOT NULL,
    "requestedAmountInr" DECIMAL(14,2) NOT NULL,
    "purpose" TEXT NOT NULL,
    "cropSeason" TEXT NOT NULL,
    "status" "CreditApplicationStatus" NOT NULL DEFAULT 'DRAFT',
    "fpoEndorsedByUserId" TEXT,
    "endorsementNotes" TEXT,
    "endorsedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CreditApplication_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "SettlementPaymentRecord_gatewayReferenceId_key" ON "SettlementPaymentRecord"("gatewayReferenceId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "SettlementPaymentRecord_gatewayReferenceId_idx" ON "SettlementPaymentRecord"("gatewayReferenceId");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "FarmerCreditProfile_farmerId_key" ON "FarmerCreditProfile"("farmerId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "FarmerCreditProfile_farmerId_idx" ON "FarmerCreditProfile"("farmerId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "FarmerCreditProfile_creditScore_idx" ON "FarmerCreditProfile"("creditScore");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "FarmerCreditProfile_riskTier_idx" ON "FarmerCreditProfile"("riskTier");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "CreditApplication_farmerId_idx" ON "CreditApplication"("farmerId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "CreditApplication_fpoId_idx" ON "CreditApplication"("fpoId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "CreditApplication_status_idx" ON "CreditApplication"("status");

-- AddForeignKey
ALTER TABLE "FarmerCreditProfile" ADD CONSTRAINT "FarmerCreditProfile_farmerId_fkey" FOREIGN KEY ("farmerId") REFERENCES "FarmerProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CreditApplication" ADD CONSTRAINT "CreditApplication_farmerId_fkey" FOREIGN KEY ("farmerId") REFERENCES "FarmerProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CreditApplication" ADD CONSTRAINT "CreditApplication_fpoId_fkey" FOREIGN KEY ("fpoId") REFERENCES "FPOProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CreditApplication" ADD CONSTRAINT "CreditApplication_fpoEndorsedByUserId_fkey" FOREIGN KEY ("fpoEndorsedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
