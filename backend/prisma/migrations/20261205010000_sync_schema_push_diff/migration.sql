-- AlterTable LogisticsProfile (idempotent sync with schema.prisma)
ALTER TABLE "LogisticsProfile"
ADD COLUMN IF NOT EXISTS "accountHolderName" TEXT,
ADD COLUMN IF NOT EXISTS "accountNumber" TEXT,
ADD COLUMN IF NOT EXISTS "adminRemarks" TEXT,
ADD COLUMN IF NOT EXISTS "bankName" TEXT,
ADD COLUMN IF NOT EXISTS "businessCertUrl" TEXT,
ADD COLUMN IF NOT EXISTS "businessRegNo" TEXT,
ADD COLUMN IF NOT EXISTS "dob" TIMESTAMP(3),
ADD COLUMN IF NOT EXISTS "driverVerified" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS "drivingLicenceNo" TEXT,
ADD COLUMN IF NOT EXISTS "emergencyContact" TEXT,
ADD COLUMN IF NOT EXISTS "gstin" TEXT,
ADD COLUMN IF NOT EXISTS "ifscCode" TEXT,
ADD COLUMN IF NOT EXISTS "licenceBackUrl" TEXT,
ADD COLUMN IF NOT EXISTS "licenceExpiry" TIMESTAMP(3),
ADD COLUMN IF NOT EXISTS "licenceFrontUrl" TEXT,
ADD COLUMN IF NOT EXISTS "ownerName" TEXT,
ADD COLUMN IF NOT EXISTS "ownershipType" TEXT DEFAULT 'Individual',
ADD COLUMN IF NOT EXISTS "panNumber" TEXT,
ADD COLUMN IF NOT EXISTS "partnerType" TEXT NOT NULL DEFAULT 'VEHICLE_OWNER',
ADD COLUMN IF NOT EXISTS "permittedClasses" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN IF NOT EXISTS "profilePhotoUrl" TEXT,
ADD COLUMN IF NOT EXISTS "rejectionReason" TEXT,
ADD COLUMN IF NOT EXISTS "verificationStatus" TEXT NOT NULL DEFAULT 'PENDING',
ADD COLUMN IF NOT EXISTS "verifiedAt" TIMESTAMP(3);

-- AlterTable ProduceListing
ALTER TABLE "ProduceListing"
ADD COLUMN IF NOT EXISTS "locationAccuracy" TEXT DEFAULT 'GPS_PIN',
ADD COLUMN IF NOT EXISTS "pickupAddress" TEXT,
ADD COLUMN IF NOT EXISTS "pincode" TEXT;

-- AlterTable Vehicle
ALTER TABLE "Vehicle"
ADD COLUMN IF NOT EXISTS "adminRemarks" TEXT,
ADD COLUMN IF NOT EXISTS "baseHub" TEXT,
ADD COLUMN IF NOT EXISTS "category" TEXT NOT NULL DEFAULT 'MCV',
ADD COLUMN IF NOT EXISTS "dimensions" TEXT,
ADD COLUMN IF NOT EXISTS "fitnessVerified" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS "fuelType" TEXT NOT NULL DEFAULT 'DIESEL',
ADD COLUMN IF NOT EXISTS "gvwKg" DOUBLE PRECISION,
ADD COLUMN IF NOT EXISTS "isRefrigerated" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS "make" TEXT,
ADD COLUMN IF NOT EXISTS "manufacturingYear" INTEGER,
ADD COLUMN IF NOT EXISTS "maxTempC" DOUBLE PRECISION,
ADD COLUMN IF NOT EXISTS "mileageKmpl" DOUBLE PRECISION,
ADD COLUMN IF NOT EXISTS "minTempC" DOUBLE PRECISION,
ADD COLUMN IF NOT EXISTS "model" TEXT,
ADD COLUMN IF NOT EXISTS "operatingDistricts" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN IF NOT EXISTS "permitVerified" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS "photoUrls" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN IF NOT EXISTS "pucVerified" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS "rejectionReason" TEXT,
ADD COLUMN IF NOT EXISTS "taxVerified" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS "verificationStatus" TEXT NOT NULL DEFAULT 'PENDING',
ADD COLUMN IF NOT EXISTS "verifiedAt" TIMESTAMP(3);

-- CreateTable VehicleDocument
CREATE TABLE IF NOT EXISTS "VehicleDocument" (
    "id" TEXT NOT NULL,
    "vehicleId" TEXT NOT NULL,
    "docType" TEXT NOT NULL,
    "docNumber" TEXT,
    "fileUrl" TEXT NOT NULL,
    "frontUrl" TEXT,
    "backUrl" TEXT,
    "issueDate" TIMESTAMP(3),
    "expiryDate" TIMESTAMP(3),
    "verificationStatus" TEXT NOT NULL DEFAULT 'PENDING',
    "adminRemarks" TEXT,
    "rejectionReason" TEXT,
    "verifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VehicleDocument_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "VehicleDocument_vehicleId_idx" ON "VehicleDocument"("vehicleId");
CREATE INDEX IF NOT EXISTS "VehicleDocument_docType_idx" ON "VehicleDocument"("docType");
CREATE INDEX IF NOT EXISTS "VehicleDocument_verificationStatus_idx" ON "VehicleDocument"("verificationStatus");
CREATE INDEX IF NOT EXISTS "LogisticsProfile_partnerType_idx" ON "LogisticsProfile"("partnerType");
CREATE INDEX IF NOT EXISTS "LogisticsProfile_verificationStatus_idx" ON "LogisticsProfile"("verificationStatus");
CREATE INDEX IF NOT EXISTS "Vehicle_verificationStatus_idx" ON "Vehicle"("verificationStatus");
CREATE INDEX IF NOT EXISTS "Vehicle_category_idx" ON "Vehicle"("category");

-- AddForeignKey
DO $$ BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'VehicleDocument_vehicleId_fkey'
    ) THEN
        ALTER TABLE "VehicleDocument"
        ADD CONSTRAINT "VehicleDocument_vehicleId_fkey"
        FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;
