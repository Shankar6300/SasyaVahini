-- AlterEnum
ALTER TYPE "AuditAction" ADD VALUE 'ASSAY_CREATED';
ALTER TYPE "AuditAction" ADD VALUE 'ASSAY_UPDATED';
ALTER TYPE "AuditAction" ADD VALUE 'LOT_GRADE_ADJUSTED';

-- CreateTable
CREATE TABLE "QualityAssay" (
    "id" TEXT NOT NULL,
    "produceLotId" TEXT NOT NULL,
    "contributionId" TEXT,
    "assayedByUserId" TEXT NOT NULL,
    "moisturePercent" DECIMAL(5,2) NOT NULL,
    "foreignMatterPercent" DECIMAL(5,2) NOT NULL,
    "sizeUniformityScore" INTEGER NOT NULL,
    "colorMaturityScore" INTEGER NOT NULL,
    "defectRatePercent" DECIMAL(5,2) NOT NULL,
    "assignedGrade" "QualityGrade" NOT NULL DEFAULT 'GRADE_A',
    "previousGrade" "QualityGrade",
    "priceAdjustmentFactor" DECIMAL(5,2) NOT NULL DEFAULT 1.00,
    "certificateCode" TEXT NOT NULL,
    "photoUrls" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "inspectorNotes" TEXT,
    "assayedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "QualityAssay_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "QualityAssay_certificateCode_key" ON "QualityAssay"("certificateCode");

-- CreateIndex
CREATE INDEX "QualityAssay_produceLotId_idx" ON "QualityAssay"("produceLotId");

-- CreateIndex
CREATE INDEX "QualityAssay_contributionId_idx" ON "QualityAssay"("contributionId");

-- CreateIndex
CREATE INDEX "QualityAssay_assayedByUserId_idx" ON "QualityAssay"("assayedByUserId");

-- CreateIndex
CREATE INDEX "QualityAssay_certificateCode_idx" ON "QualityAssay"("certificateCode");

-- CreateIndex
CREATE INDEX "QualityAssay_assignedGrade_idx" ON "QualityAssay"("assignedGrade");

-- CreateIndex
CREATE INDEX "QualityAssay_assayedAt_idx" ON "QualityAssay"("assayedAt");

-- AddForeignKey
ALTER TABLE "QualityAssay" ADD CONSTRAINT "QualityAssay_produceLotId_fkey" FOREIGN KEY ("produceLotId") REFERENCES "ProduceLot"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QualityAssay" ADD CONSTRAINT "QualityAssay_contributionId_fkey" FOREIGN KEY ("contributionId") REFERENCES "ProduceLotContribution"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QualityAssay" ADD CONSTRAINT "QualityAssay_assayedByUserId_fkey" FOREIGN KEY ("assayedByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
