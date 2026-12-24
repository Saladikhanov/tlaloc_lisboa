-- CreateEnum
CREATE TYPE "ClosureReason" AS ENUM ('christmas', 'easter', 'summer', 'public_holiday', 'private_event', 'sudden', 'other');

-- CreateTable
CREATE TABLE "RestaurantClosure" (
    "id" TEXT NOT NULL,
    "startDate" TEXT NOT NULL,
    "endDate" TEXT NOT NULL,
    "reason" "ClosureReason" NOT NULL,
    "noticeDays" INTEGER NOT NULL DEFAULT 14,
    "note" TEXT,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RestaurantClosure_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "RestaurantClosure_endDate_startDate_idx" ON "RestaurantClosure"("endDate", "startDate");
