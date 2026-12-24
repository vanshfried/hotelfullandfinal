-- CreateEnum
CREATE TYPE "BookingSource" AS ENUM ('ONLINE', 'OFFLINE_ENTRY');

-- AlterTable
ALTER TABLE "BookingRoom" ADD COLUMN     "checkInAt" TIMESTAMPTZ(3),
ADD COLUMN     "checkOutAt" TIMESTAMPTZ(3);

-- CreateIndex
CREATE INDEX "BookingRoom_roomId_checkInAt_checkOutAt_reservationStatus_idx" ON "BookingRoom"("roomId", "checkInAt", "checkOutAt", "reservationStatus");
