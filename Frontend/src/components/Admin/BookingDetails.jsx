const BookingDetails = ({
  selectedBooking,
  detailsLoading,
  busyId,
  onBack,
  onCheckIn,
  onEndReservation,
  formatDate,
  money,
  STATUS_LABEL,
  styles,
}) => {
  if (detailsLoading) {
    return (
      <div className={styles.empty}>
        <p>Loading booking details...</p>
      </div>
    );
  }

  if (!selectedBooking) {
    return (
      <div className={styles.empty}>
        <p>Booking details not found.</p>
        <button type="button" className={styles.backBtn} onClick={onBack}>
          ← Back to bookings
        </button>
      </div>
    );
  }

  const booking = selectedBooking;
  const isBusy = busyId === booking.id;

  return (
    <div className={styles.detailPage}>
      <button type="button" className={styles.backBtn} onClick={onBack}>
        ← Back to bookings
      </button>

      {/* BOOKING HEADER */}
      <div className={styles.detailHeader}>
        <div>
          <span className={styles.eyebrow}>BOOKING REFERENCE</span>

          <h2>{booking.bookingCode || booking.id}</h2>
        </div>

        <span className={`${styles.badge} ${styles[booking.status] || ""}`}>
          {STATUS_LABEL[booking.status] || booking.status}
        </span>
      </div>

      {/* BOOKING INFORMATION */}
      <div className={styles.detailGrid}>
        {/* GUEST INFORMATION */}
        <div className={styles.panel}>
          <h3>Guest Information</h3>

          <p>
            <strong>Name:</strong> {booking.guestName || "—"}
          </p>

          <p>
            <strong>Email:</strong> {booking.guestEmail || "—"}
          </p>

          <p>
            <strong>Phone:</strong> {booking.guestPhone || "—"}
          </p>

          <p>
            <strong>Guests:</strong> {booking.guestsCount ?? "—"}
          </p>
        </div>

        {/* STAY DETAILS */}
        <div className={styles.panel}>
          <h3>Stay Details</h3>

          <p>
            <strong>Check-in:</strong> {formatDate(booking.checkIn)}
          </p>

          <p>
            <strong>Check-out:</strong> {formatDate(booking.checkOut)}
          </p>

          <p>
            <strong>Rooms:</strong>
          </p>

          {booking.bookingRooms?.length > 0 ? (
            booking.bookingRooms.map((item) => (
              <p key={item.id}>
                Room {item.room?.roomNumber || "—"} ·{" "}
                {item.room?.roomType?.name || "Room"}
              </p>
            ))
          ) : (
            <p>No room information available.</p>
          )}
        </div>

        {/* PAYMENT SUMMARY */}
        <div className={styles.panel}>
          <h3>Payment Summary</h3>

          <p>
            <strong>Total:</strong> {money(booking.totalAmount)}
          </p>

          <p>
            <strong>Advance:</strong> {money(booking.advanceAmount)}
          </p>

          <p>
            <strong>Remaining balance:</strong> {money(booking.balanceAmount)}
          </p>

          <p className={styles.muted}>
            Remaining balance is collected outside this system.
          </p>
        </div>

        {/* PAYMENT HISTORY */}
        <div className={styles.panel}>
          <h3>Payment History</h3>

          {booking.payments?.length > 0 ? (
            booking.payments.map((payment) => (
              <div className={styles.paymentRow} key={payment.id}>
                <div>
                  <strong>{payment.purpose || "Payment"}</strong>

                  <span>
                    {payment.method || "—"} · {payment.status || "—"}
                  </span>
                </div>

                <strong>{money(payment.amount)}</strong>
              </div>
            ))
          ) : (
            <p>No payment records.</p>
          )}
        </div>
      </div>

      {/* ADD-ONS */}
      {booking.addOns?.length > 0 && (
        <div className={styles.panel}>
          <h3>Add-ons</h3>

          {booking.addOns.map((item, index) => (
            <p key={item.id || index}>
              {item.name} × {item.quantity} — {money(item.totalPrice)}
            </p>
          ))}
        </div>
      )}

      {/* RESERVATION ACTIONS */}
      <div className={styles.actionPanel}>
        <h3>Reservation Actions</h3>

        {booking.status === "CONFIRMED" && (
          <button
            type="button"
            className={styles.primaryBtn}
            disabled={isBusy}
            onClick={() => onCheckIn()}
          >
            {isBusy ? "Processing..." : "✓ Mark Check-in"}
          </button>
        )}

        {["CONFIRMED", "CHECKED_IN"].includes(booking.status) && (
          <button
            type="button"
            className={styles.dangerBtn}
            disabled={isBusy}
            onClick={() => onEndReservation()}
          >
            {isBusy
              ? "Processing..."
              : booking.status === "CHECKED_IN"
                ? "End Reservation & Make Vacant"
                : "End Reservation / Mark No-show"}
          </button>
        )}

        {booking.status === "CHECKED_OUT" && (
          <p>This reservation has already been checked out.</p>
        )}

        {booking.status === "NO_SHOW" && (
          <p>This booking has been marked as a no-show.</p>
        )}
      </div>
    </div>
  );
};

export default BookingDetails;
