
export const releaseExpiredHolds = async (tx) => {
  const now = new Date();

  // First, atomically expire only bookings that
  // are still pending payment and past their deadline.
  const expiredBookings = await tx.booking.updateManyAndReturn({
    where: {
      status: "PENDING_PAYMENT",
      expiresAt: {
        lte: now,
      },
    },
    data: {
      status: "EXPIRED",
    },
    select: {
      id: true,
    },
  });

  if (expiredBookings.length === 0) {
    return 0;
  }

  const bookingIds = expiredBookings.map(
    booking => booking.id
  );

  // Release rooms only for bookings successfully expired.
  await tx.bookingRoom.updateMany({
    where: {
      bookingId: {
        in: bookingIds,
      },
      reservationStatus: "HELD",
    },
    data: {
      reservationStatus: "RELEASED",
    },
  });

  return expiredBookings.length;
};
