CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE "BookingRoom"
ADD CONSTRAINT "no_overlapping_room_reservations"
EXCLUDE USING GIST (
    "roomId" WITH =,
    daterange("checkIn", "checkOut", '[)') WITH &&
)
WHERE (
    "reservationStatus" IN ('HELD', 'CONFIRMED')
);