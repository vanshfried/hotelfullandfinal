
CREATE TABLE "RoomImage" (
    "id" TEXT NOT NULL,
    "roomTypeId" TEXT NOT NULL,
    "imageUrl" TEXT NOT NULL,
    "altText" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RoomImage_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "RoomImage_roomTypeId_sortOrder_idx"
ON "RoomImage"("roomTypeId", "sortOrder");

CREATE INDEX "RoomImage_roomTypeId_isPrimary_idx"
ON "RoomImage"("roomTypeId", "isPrimary");

ALTER TABLE "RoomImage"
ADD CONSTRAINT "RoomImage_roomTypeId_fkey"
FOREIGN KEY ("roomTypeId")
REFERENCES "RoomType"("id")
ON DELETE RESTRICT
ON UPDATE CASCADE;
