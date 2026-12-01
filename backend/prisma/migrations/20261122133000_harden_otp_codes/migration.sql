-- Harden account OTP verification with attempt tracking and lockouts.
ALTER TABLE "OtpCode"
  ADD COLUMN "attempts" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "lockedUntil" TIMESTAMP(3);

DROP INDEX IF EXISTS "OtpCode_userId_idx";
CREATE INDEX "OtpCode_userId_purpose_createdAt_idx"
  ON "OtpCode"("userId", "purpose", "createdAt");
