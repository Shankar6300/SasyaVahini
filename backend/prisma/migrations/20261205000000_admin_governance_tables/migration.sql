-- CreateTable PlatformConfig
CREATE TABLE IF NOT EXISTS "PlatformConfig" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL DEFAULT 'DEFAULT',
    "baseFreightRatePerKm" DOUBLE PRECISION NOT NULL DEFAULT 28.0,
    "platformFeePct" DOUBLE PRECISION NOT NULL DEFAULT 0.02,
    "maxFpoCommissionPercent" DOUBLE PRECISION NOT NULL DEFAULT 5.0,
    "perTonKmRate" DOUBLE PRECISION NOT NULL DEFAULT 2.5,
    "reeferSurchargePercent" DOUBLE PRECISION NOT NULL DEFAULT 18.0,
    "detentionRatePerHour" DOUBLE PRECISION NOT NULL DEFAULT 250.0,
    "spoilageTempThresholdC" DOUBLE PRECISION NOT NULL DEFAULT 10.0,
    "maxMoistureTolerancePercent" DOUBLE PRECISION NOT NULL DEFAULT 14.0,
    "maxForeignMatterPercent" DOUBLE PRECISION NOT NULL DEFAULT 2.5,
    "gradeDowngradeAnomalyAlert" BOOLEAN NOT NULL DEFAULT true,
    "cropTempThresholds" JSONB,
    "mspOverrides" JSONB,
    "history" JSONB,
    "version" INTEGER NOT NULL DEFAULT 1,
    "updatedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlatformConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable FieldInspector
CREATE TABLE IF NOT EXISTS "FieldInspector" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT,
    "organization" TEXT NOT NULL,
    "inspectorType" TEXT NOT NULL DEFAULT 'THIRD_PARTY_LAB',
    "certificationNo" TEXT NOT NULL,
    "assignedDistricts" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "cropsCertified" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "verificationStatus" TEXT NOT NULL DEFAULT 'PENDING',
    "verificationNotes" TEXT,
    "totalAssaysConducted" INTEGER NOT NULL DEFAULT 0,
    "anomalyCount" INTEGER NOT NULL DEFAULT 0,
    "verifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FieldInspector_pkey" PRIMARY KEY ("id")
);

-- CreateTable QualityAssay
CREATE TABLE IF NOT EXISTS "QualityAssay" (
    "id" TEXT NOT NULL,
    "certificateCode" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL DEFAULT 'DIRECT_ORDER',
    "orderNumber" TEXT,
    "orderId" TEXT,
    "produceLotId" TEXT,
    "cropName" TEXT NOT NULL,
    "district" TEXT,
    "supplierName" TEXT NOT NULL,
    "supplierRole" TEXT NOT NULL DEFAULT 'FARMER',
    "buyerName" TEXT,
    "inspectorId" TEXT,
    "inspectorName" TEXT,
    "quantityKg" DOUBLE PRECISION NOT NULL,
    "assumedGrade" "QualityGrade" NOT NULL DEFAULT 'GRADE_A',
    "assignedGrade" "QualityGrade" NOT NULL DEFAULT 'GRADE_A',
    "gradePrices" JSONB,
    "lockedUnitPrice" DOUBLE PRECISION NOT NULL,
    "moisturePercent" DOUBLE PRECISION NOT NULL,
    "foreignMatterPercent" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "sizeUniformityPercent" DOUBLE PRECISION,
    "visualDefectsNotes" TEXT,
    "meterReadingRef" TEXT,
    "photoUrls" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "buyerSignOffStatus" TEXT NOT NULL DEFAULT 'PENDING_BUYER_REVIEW',
    "auditStatus" TEXT NOT NULL DEFAULT 'PENDING_AUDIT',
    "anomalyFlags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "severity" TEXT NOT NULL DEFAULT 'NONE',
    "adminAuditNotes" TEXT,
    "auditedBy" TEXT,
    "auditedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "QualityAssay_pkey" PRIMARY KEY ("id")
);

-- CreateTable DisputeTicket
CREATE TABLE IF NOT EXISTS "DisputeTicket" (
    "id" TEXT NOT NULL,
    "ticketNumber" TEXT NOT NULL,
    "orderId" TEXT,
    "orderNumber" TEXT,
    "ticketOrigin" TEXT NOT NULL DEFAULT 'BUYER_DELIVERY_CLAIM',
    "raisedByUserId" TEXT,
    "raisedByRole" TEXT NOT NULL DEFAULT 'BUYER',
    "againstUserId" TEXT,
    "disputeReason" TEXT NOT NULL,
    "disputeDescription" TEXT NOT NULL,
    "evidenceUrls" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "discussionLogs" JSONB,
    "qualityAssaySummary" JSONB,
    "logisticsTelemetry" JSONB,
    "escrowStatus" TEXT NOT NULL DEFAULT 'DISPUTED',
    "escrowDepositRef" TEXT,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "arbitrationVerdict" TEXT,
    "splitBuyerPercent" INTEGER,
    "arbitrationRemarks" TEXT,
    "resolvedBy" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DisputeTicket_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "PlatformConfig_key_key" ON "PlatformConfig"("key");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "FieldInspector_certificationNo_key" ON "FieldInspector"("certificationNo");
CREATE INDEX IF NOT EXISTS "FieldInspector_verificationStatus_idx" ON "FieldInspector"("verificationStatus");
CREATE INDEX IF NOT EXISTS "FieldInspector_inspectorType_idx" ON "FieldInspector"("inspectorType");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "QualityAssay_certificateCode_key" ON "QualityAssay"("certificateCode");
CREATE INDEX IF NOT EXISTS "QualityAssay_auditStatus_idx" ON "QualityAssay"("auditStatus");
CREATE INDEX IF NOT EXISTS "QualityAssay_orderId_idx" ON "QualityAssay"("orderId");
CREATE INDEX IF NOT EXISTS "QualityAssay_inspectorId_idx" ON "QualityAssay"("inspectorId");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "DisputeTicket_ticketNumber_key" ON "DisputeTicket"("ticketNumber");
CREATE INDEX IF NOT EXISTS "DisputeTicket_status_idx" ON "DisputeTicket"("status");
CREATE INDEX IF NOT EXISTS "DisputeTicket_orderId_idx" ON "DisputeTicket"("orderId");

-- AddForeignKey
DO $$ BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'QualityAssay_inspectorId_fkey'
    ) THEN
        ALTER TABLE "QualityAssay"
        ADD CONSTRAINT "QualityAssay_inspectorId_fkey"
        FOREIGN KEY ("inspectorId") REFERENCES "FieldInspector"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
END $$;
