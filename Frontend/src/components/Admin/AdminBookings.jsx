const AdminBookings = ({
  bookings,
  onOpenBooking,
  formatDate,
  money,
  STATUS_LABEL,
  styles,
}) => {
  return (
    <section>
      <div className={styles.sectionHeading}>
        <div>
          <h2>Bookings</h2>
          <p>Manage guest reservations and check-in/check-out.</p>
        </div>
      </div>

      {bookings.length === 0 ? (
        <div className={styles.empty}>
          <h3>No bookings found</h3>
          <p>New reservations will appear here.</p>
        </div>
      ) : (
        <div className={styles.bookingList}>
          {bookings.map((booking) => (
            <button
              type="button"
              key={booking.id}
              className={styles.bookingCard}
              onClick={() => onOpenBooking(booking.id)}
            >
              <div className={styles.bookingTop}>
                <div>
                  <span className={styles.eyebrow}>
                    {booking.bookingCode || booking.id}
                  </span>
                  <h3>{booking.guestName || booking.user?.name || "Guest"}</h3>
                </div>

                <span
                  className={`${styles.badge} ${styles[booking.status] || ""}`}
                >
                  {STATUS_LABEL[booking.status] || booking.status}
                </span>
              </div>

              <div className={styles.bookingInfo}>
                <span>Check-in: {formatDate(booking.checkIn)}</span>
                <span>Check-out: {formatDate(booking.checkOut)}</span>
              </div>

              <div className={styles.bookingBottom}>
                <span>{booking.bookingRooms?.length || 0} room(s)</span>
                <strong>{money(booking.totalAmount)}</strong>
              </div>
            </button>
          ))}
        </div>
      )}
    </section>
  );
};

export default AdminBookings;
