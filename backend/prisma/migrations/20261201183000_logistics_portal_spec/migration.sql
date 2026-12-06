-- SasyaVahini Logistics Portal Extension (Dual-OTP, Live Availability, IoT Cold-Chain, PlatformConfig, Disputes)
ALTER TABLE "Vehicle" ADD COLUMN IF NOT EXISTS "isOnline" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Vehicle" ADD COLUMN IF NOT EXISTS "perKmRate" DOUBLE PRECISION;
ALTER TABLE "Vehicle" ADD COLUMN IF NOT EXISTS "baseFare" DOUBLE PRECISION;

ALTER TABLE "Shipment" ADD COLUMN IF NOT EXISTS "pickupOtp" TEXT;
ALTER TABLE "Shipment" ADD COLUMN IF NOT EXISTS "pickupOtpVerifiedAt" TIMESTAMP(3);
ALTER TABLE "Shipment" ADD COLUMN IF NOT EXISTS "escrowStatus" TEXT NOT NULL DEFAULT 'ESCROW_HELD';
ALTER TABLE "Shipment" ADD COLUMN IF NOT EXISTS "paymentCleared" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Shipment" ADD COLUMN IF NOT EXISTS "cropName" TEXT;
ALTER TABLE "Shipment" ADD COLUMN IF NOT EXISTS "verifiedGrade" TEXT;
ALTER TABLE "Shipment" ADD COLUMN IF NOT EXISTS "driverPayoutRs" DOUBLE PRECISION;
ALTER TABLE "Shipment" ADD COLUMN IF NOT EXISTS "driverOriginToPickupKm" DOUBLE PRECISION;

ALTER TABLE "ShipmentStop" ADD COLUMN IF NOT EXISTS "farmerPhone" TEXT;

ALTER TABLE "LocationPing" ADD COLUMN IF NOT EXISTS "humidityPercent" DOUBLE PRECISION;
ALTER TABLE "LocationPing" ADD COLUMN IF NOT EXISTS "ethylenePpm" DOUBLE PRECISION;
ALTER TABLE "LocationPing" ADD COLUMN IF NOT EXISTS "spoilageAlert" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "LocationPing" ADD COLUMN IF NOT EXISTS "spoilageNotes" TEXT;

CREATE TABLE IF NOT EXISTS "PlatformConfig" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "maxFpoCommissionPercent" DOUBLE PRECISION NOT NULL DEFAULT 5.0,
    "platformFeePercent" DOUBLE PRECISION NOT NULL DEFAULT 2.0,
    "baseFreightRatePerKm" DOUBLE PRECISION NOT NULL DEFAULT 18.0,
    "spoilageTempThresholdC" DOUBLE PRECISION NOT NULL DEFAULT 18.0,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PlatformConfig_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "DisputeTicket" (
    "id" TEXT NOT NULL,
    "orderId" TEXT,
    "shipmentId" TEXT,
    "lotId" TEXT,
    "raisedByUserId" TEXT NOT NULL,
    "againstUserId" TEXT,
    "category" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "adminResolutionNotes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DisputeTicket_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "DisputeTicket_orderId_idx" ON "DisputeTicket"("orderId");
CREATE INDEX IF NOT EXISTS "DisputeTicket_shipmentId_idx" ON "DisputeTicket"("shipmentId");
CREATE INDEX IF NOT EXISTS "DisputeTicket_raisedByUserId_idx" ON "DisputeTicket"("raisedByUserId");
CREATE INDEX IF NOT EXISTS "DisputeTicket_status_idx" ON "DisputeTicket"("status");
