-- CreateEnum
CREATE TYPE "SwychrPaymentKind" AS ENUM ('CREDIT_RECHARGE', 'LESSON_COLLECTION');

-- CreateEnum
CREATE TYPE "SwychrPaymentStatus" AS ENUM ('PENDING', 'PROCESSING', 'SUCCESSFUL', 'FAILED', 'EXPIRED', 'DECLINED', 'REJECTED', 'REFUNDED');

-- CreateTable
CREATE TABLE "SwychrPayment" (
    "id" TEXT NOT NULL,
    "kind" "SwychrPaymentKind" NOT NULL,
    "status" "SwychrPaymentStatus" NOT NULL DEFAULT 'PENDING',
    "mode" TEXT NOT NULL DEFAULT 'sandbox',
    "transactionId" TEXT NOT NULL,
    "swychrReference" TEXT,
    "swychrLinkId" TEXT,
    "paymentUrl" TEXT,
    "amountUsd" DECIMAL(12,2) NOT NULL,
    "chargeAmount" DECIMAL(12,2) NOT NULL,
    "chargeCurrency" TEXT NOT NULL DEFAULT 'USD',
    "countryCode" TEXT NOT NULL,
    "paymentMethod" TEXT NOT NULL DEFAULT 'MOBILE',
    "mobile" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "teacherId" TEXT,
    "lessonId" TEXT,
    "platformFeeUsd" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "teacherNetUsd" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "payoutStatus" TEXT NOT NULL DEFAULT 'NONE',
    "credited" BOOLEAN NOT NULL DEFAULT false,
    "metadata" JSONB,
    "paidAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SwychrPayment_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SwychrPayment_transactionId_key" ON "SwychrPayment"("transactionId");
CREATE INDEX "SwychrPayment_userId_createdAt_idx" ON "SwychrPayment"("userId", "createdAt");
CREATE INDEX "SwychrPayment_status_kind_idx" ON "SwychrPayment"("status", "kind");
CREATE INDEX "SwychrPayment_lessonId_idx" ON "SwychrPayment"("lessonId");

ALTER TABLE "SwychrPayment" ADD CONSTRAINT "SwychrPayment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SwychrPayment" ADD CONSTRAINT "SwychrPayment_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES "TeacherProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "SwychrPayment" ADD CONSTRAINT "SwychrPayment_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "Lesson"("id") ON DELETE SET NULL ON UPDATE CASCADE;
