CREATE TYPE "PaymentStatus" AS ENUM ('UNPAID', 'PENDING', 'PAID', 'FAILED', 'REFUNDED');

ALTER TABLE "Booking"
  ADD COLUMN "paymentStatus" "PaymentStatus" NOT NULL DEFAULT 'UNPAID',
  ADD COLUMN "paymentProvider" TEXT,
  ADD COLUMN "paymentAmountUzs" INTEGER,
  ADD COLUMN "telegramPaymentChargeId" TEXT,
  ADD COLUMN "providerPaymentChargeId" TEXT,
  ADD COLUMN "paidAt" TIMESTAMPTZ(3),
  ADD COLUMN "expiresAt" TIMESTAMPTZ(3);

CREATE INDEX "Booking_status_expiresAt_idx" ON "Booking"("status", "expiresAt");
