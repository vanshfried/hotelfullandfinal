import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { bookingApi } from "../services/api";
import styles from "./styles/CustomerBookings.module.css";

const formatPrice = (value) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(value || 0));

const parseDate = (value) => {
  if (!value) return null;
  return new Date(`${String(value).slice(0, 10)}T12:00:00`);
};

const formatDate = (value) => {
  const date = parseDate(value);
  if (!date || Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
};
const formatDateTime = (value) => {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
};

const getRefundStatus = (status) => {
  const statuses = {
    PENDING: { label: "Processing", className: "pending" },
    PROCESSED: { label: "Refunded", className: "completed" },
    COMPLETED: { label: "Refunded", className: "completed" },
    SUCCESS: { label: "Refunded", className: "completed" },
    FAILED: { label: "Failed", className: "cancelled" },
    REJECTED: { label: "Rejected", className: "cancelled" },
  };

  return (
    statuses[status] || {
      label: status || "Unknown",
      className: "expired",
    }
  );
};
const getNights = (checkIn, checkOut) => {
  const start = parseDate(checkIn);
  const end = parseDate(checkOut);

  if (!start || !end) return null;

  return Math.max(0, Math.round((end - start) / (1000 * 60 * 60 * 24)));
};

const getBookingStatus = (booking, isHistory) => {
  if (booking.status === "CONFIRMED" && isHistory) {
    return { label: "Completed", className: "completed" };
  }

  const statuses = {
    PENDING_PAYMENT: {
      label: "Payment pending",
      className: "pending",
    },
    CONFIRMED: {
      label: "Confirmed",
      className: "confirmed",
    },
    CANCELLED: {
      label: "Cancelled",
      className: "cancelled",
    },
    EXPIRED: {
      label: "Expired",
      className: "expired",
    },
    NO_SHOW: {
      label: "No show",
      className: "cancelled",
    },
  };

  return (
    statuses[booking.status] || {
      label: booking.status || "Unknown",
      className: "expired",
    }
  );
};

const getRoomDescription = (booking) => {
  const rooms = booking.bookingRooms || [];

  if (!rooms.length) return "Room details unavailable";

  return rooms
    .map((bookingRoom) => {
      const roomType =
        bookingRoom.room?.roomType?.name ||
        bookingRoom.roomType?.name ||
        "Room";

      const roomNumber = bookingRoom.room?.roomNumber;

      return roomNumber ? `${roomType} · Room ${roomNumber}` : roomType;
    })
    .join(", ");
};

const getPaymentLabel = (booking) => {
  const payments = booking.payments || [];

  // Expired bookings should not show an active payment message.
  if (booking.status === "EXPIRED") {
    const hasCapturedPayment = payments.some(
      (payment) =>
        payment.status === "CAPTURED" ||
        payment.status === "PARTIALLY_REFUNDED" ||
        payment.status === "REFUNDED",
    );

    return hasCapturedPayment ? "Payment requires review" : "Not paid";
  }

  if (!payments.length) {
    return booking.status === "PENDING_PAYMENT"
      ? "Payment not completed"
      : "No payment details";
  }

  if (payments.some((payment) => payment.status === "PARTIALLY_REFUNDED")) {
    return "Partially refunded";
  }

  if (payments.every((payment) => payment.status === "REFUNDED")) {
    return "Refunded";
  }

  const captured = payments.filter((payment) => payment.status === "CAPTURED");

  const paidAmount = captured.reduce(
    (sum, payment) =>
      sum +
      Math.max(
        0,
        Number(payment.amount || 0) - Number(payment.refundedAmount || 0),
      ),
    0,
  );

  if (paidAmount > 0) {
    return `${formatPrice(paidAmount)} paid`;
  }

  if (payments.some((payment) => payment.status === "FAILED")) {
    return "Payment failed";
  }

  if (
    payments.some((payment) =>
      ["CREATED", "AUTHORIZED"].includes(payment.status),
    )
  ) {
    return "Awaiting payment";
  }

  return "Payment processing";
};

function BookingCard({ booking, isHistory, onCancel }) {
  const status = getBookingStatus(booking, isHistory);
  const nights = getNights(booking.checkIn, booking.checkOut);

  return (
    <article className={styles.bookingCard}>
      <div className={styles.cardTop}>
        <div>
          <span className={styles.bookingLabel}>BOOKING REFERENCE</span>
          <h2 className={styles.bookingCode}>
            {booking.bookingCode || booking.id}
          </h2>
        </div>

        <span className={`${styles.status} ${styles[status.className]}`}>
          {status.label}
        </span>
      </div>

      <div className={styles.cardDivider} />

      <div className={styles.staySection}>
        <div className={styles.stayDates}>
          <div className={styles.dateBlock}>
            <span className={styles.detailLabel}>CHECK-IN</span>
            <strong>{formatDate(booking.checkIn)}</strong>
          </div>

          <div className={styles.dateArrow}>→</div>

          <div className={styles.dateBlock}>
            <span className={styles.detailLabel}>CHECK-OUT</span>
            <strong>{formatDate(booking.checkOut)}</strong>
          </div>
        </div>

        <div className={styles.stayMeta}>
          {nights !== null && (
            <span>
              {nights} {nights === 1 ? "night" : "nights"}
            </span>
          )}
          <span>
            {booking.guestsCount || 1}{" "}
            {(booking.guestsCount || 1) === 1 ? "guest" : "guests"}
          </span>
        </div>
      </div>

      <div className={styles.roomInfo}>
        <span className={styles.roomIcon}>⌂</span>
        <div>
          <span className={styles.detailLabel}>YOUR ACCOMMODATION</span>
          <p>{getRoomDescription(booking)}</p>
        </div>
      </div>

      {booking.addOns?.length > 0 && (
        <div className={styles.addOns}>
          <span className={styles.detailLabel}>ADDITIONAL SERVICES</span>
          <p>
            {booking.addOns
              .map((item) => item.name)
              .filter(Boolean)
              .join(", ")}
          </p>
        </div>
      )}

      <div className={styles.cardDivider} />

      <div className={styles.cardBottom}>
        <div className={styles.paymentInfo}>
          <span className={styles.detailLabel}>PAYMENT</span>
          <strong>{getPaymentLabel(booking)}</strong>
        </div>

        <div className={styles.totalInfo}>
          <span className={styles.detailLabel}>TOTAL AMOUNT</span>
          <strong>{formatPrice(booking.totalAmount)}</strong>
        </div>
      </div>

      {booking.status === "CANCELLED" && booking.cancellationReason && (
        <div className={styles.notice}>
          <strong>Cancellation reason</strong>
          <p>{booking.cancellationReason}</p>
        </div>
      )}

      {booking.status === "PENDING_PAYMENT" && (
        <div className={styles.notice}>
          Your booking is awaiting payment. It is not confirmed yet.
        </div>
      )}
      {booking.status === "CONFIRMED" && !isHistory && (
        <div className={styles.cancelSection}>
          <button
            type="button"
            className={styles.cancelButton}
            onClick={() => onCancel(booking)}
          >
            Cancel Booking
          </button>
        </div>
      )}
    </article>
  );
}

function RefundCard({ refund }) {
  const status = getRefundStatus(refund.refundStatus);

  return (
    <article className={styles.bookingCard}>
      <div className={styles.cardTop}>
        <div>
          <span className={styles.bookingLabel}>BOOKING REFERENCE</span>
          <h2 className={styles.bookingCode}>
            {refund.bookingCode || refund.bookingId}
          </h2>
        </div>

        <span className={`${styles.status} ${styles[status.className]}`}>
          {status.label}
        </span>
      </div>

      <div className={styles.cardDivider} />

      <div className={styles.cardBottom}>
        <div className={styles.paymentInfo}>
          <span className={styles.detailLabel}>REFUND AMOUNT</span>
          <strong>{formatPrice(refund.refundAmount)}</strong>
        </div>

        <div className={styles.totalInfo}>
          <span className={styles.detailLabel}>REQUESTED ON</span>
          <strong>{formatDateTime(refund.requestedAt)}</strong>
        </div>
      </div>

      {refund.refundReason && (
        <div className={styles.notice}>
          <strong>Reason</strong>
          <p>{refund.refundReason}</p>
        </div>
      )}

      {refund.refundReference && (
        <div className={styles.refundReference}>
          <span className={styles.detailLabel}>RAZORPAY REFUND REFERENCE</span>
          <strong>{refund.refundReference}</strong>
        </div>
      )}
    </article>
  );
}
function BookingListPage({ type }) {
  const isHistory = type === "history";

  const [selectedBooking, setSelectedBooking] = useState(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelling, setCancelling] = useState(false);
  const [cancelMessage, setCancelMessage] = useState("");
  const [cancelError, setCancelError] = useState("");
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const isRefundHistory = type === "refunds";

  const [refunds, setRefunds] = useState([]);
  const loadBookings = async () => {
    setLoading(true);
    setError("");

    try {
      const response = isRefundHistory
        ? await bookingApi.getRefundHistory()
        : isHistory
          ? await bookingApi.getBookingHistory()
          : await bookingApi.getMyBookings();

      if (!response?.success) {
        throw new Error(response?.message || "Unable to load your records.");
      }

      if (isRefundHistory) {
        setRefunds(response.data || []);
      } else {
        setBookings(response.data || []);
      }
    } catch (err) {
      setError(
        err.status === 401
          ? "Your session has expired. Please sign in again."
          : err.message || "Unable to load your records.",
      );
    } finally {
      setLoading(false);
    }
  };
  const handleCancelBooking = async () => {
    if (!selectedBooking || cancelling) return;

    setCancelling(true);
    setCancelError("");
    setCancelMessage("");

    try {
      const response = await bookingApi.cancelBooking(
        selectedBooking.id,
        cancelReason.trim(),
      );

      if (!response?.success) {
        throw new Error(response?.message || "Unable to cancel this booking.");
      }

      setCancelMessage(
        response.message || "Your cancellation request was processed.",
      );

      setSelectedBooking(null);
      setCancelReason("");

      await loadBookings();
    } catch (err) {
      setCancelError(err.message || "Unable to process your cancellation.");
    } finally {
      setCancelling(false);
    }
  };

  useEffect(() => {
    loadBookings();
  }, [type]);

  const pageTitle = isRefundHistory
    ? "Refund History"
    : isHistory
      ? "Booking History"
      : "My Bookings";

  const records = isRefundHistory ? refunds : bookings;

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <Link to="/" className={styles.logo}>
          Patnitop Hill<span>.</span>
        </Link>

        <nav className={styles.nav}>
          <Link
            to="/my-bookings"
            className={!isHistory && !isRefundHistory ? styles.activeNav : ""}
          >
            My Bookings
          </Link>

          <Link
            to="/booking-history"
            className={isHistory ? styles.activeNav : ""}
          >
            History
          </Link>
          <Link
            to="/refund-history"
            className={isRefundHistory ? styles.activeNav : ""}
          >
            Refunds
          </Link>

          <Link to="/" className={styles.homeLink}>
            Home
          </Link>
        </nav>
      </header>

      <section className={styles.hero}>
        <div className={styles.heroInner}>
          <span className={styles.eyebrow}>YOUR STAYS · YOUR JOURNEY</span>

          <h1>{pageTitle}</h1>

          <p>
            {isHistory
              ? "Look back at the stays and experiences you've booked with us."
              : "All your upcoming stays and booking details, together in one place."}
          </p>
        </div>
      </section>

      <section className={styles.content}>
        <div className={styles.sectionHeading}>
          <div>
            <span className={styles.sectionEyebrow}>
              {isRefundHistory
                ? "PAYMENTS & REFUNDS"
                : isHistory
                  ? "PAST RESERVATIONS"
                  : "YOUR RESERVATIONS"}
            </span>

            <h2>
              {isRefundHistory
                ? "Your refund requests"
                : isHistory
                  ? "Previous stays"
                  : "Upcoming stays"}
            </h2>
          </div>

          <button
            type="button"
            className={styles.refreshButton}
            onClick={loadBookings}
            disabled={loading}
          >
            {loading ? "Loading..." : "↻ Refresh"}
          </button>
        </div>

        {loading && (
          <div className={styles.messageState}>
            <span className={styles.loader} />
            <p>
              {isRefundHistory
                ? "Loading your refund history..."
                : "Loading your bookings..."}
            </p>
          </div>
        )}

        {!loading && error && (
          <div className={styles.errorState}>
            <h3>We couldn't load your bookings</h3>
            <p>{error}</p>

            <div className={styles.stateActions}>
              <button onClick={loadBookings} type="button">
                Try again
              </button>

              {error.includes("session") && <Link to="/auth">Sign in</Link>}
            </div>
          </div>
        )}

        {!loading && !error && records.length === 0 && (
          <div className={styles.emptyState}>
            <div className={styles.emptyIcon}>{isHistory ? "⌂" : "✦"}</div>

            <h3>
              {isRefundHistory
                ? "No refunds yet"
                : isHistory
                  ? "No booking history yet"
                  : "Nothing booked just yet"}
            </h3>

            <p>
              {isRefundHistory
                ? "Refund requests associated with your bookings will appear here."
                : isHistory
                  ? "Your completed and past reservations will appear here."
                  : "Your upcoming reservations will appear here once you make a booking."}
            </p>

            <Link to="/#rooms" className={styles.primaryButton}>
              Explore our rooms
            </Link>
          </div>
        )}

        {!loading && !error && records.length > 0 && (
          <>
            <p className={styles.resultCount}>
              {records.length}{" "}
              {isRefundHistory
                ? records.length === 1
                  ? "refund"
                  : "refunds"
                : records.length === 1
                  ? "booking"
                  : "bookings"}{" "}
              found
            </p>

            <div className={styles.bookingList}>
              {records.map((record) =>
                isRefundHistory ? (
                  <RefundCard key={record.id} refund={record} />
                ) : (
                  <BookingCard
                    key={record.id}
                    booking={record}
                    isHistory={isHistory}
                    onCancel={setSelectedBooking}
                  />
                ),
              )}
            </div>
          </>
        )}
      </section>
      {selectedBooking && (
        <div className={styles.modalOverlay}>
          <div className={styles.cancelModal}>
            <span className={styles.sectionEyebrow}>BOOKING CANCELLATION</span>

            <h2>Cancel this booking?</h2>

            <p>
              Booking reference:{" "}
              <strong>
                {selectedBooking.bookingCode || selectedBooking.id}
              </strong>
            </p>

            <div className={styles.refundInfo}>
              <strong>Cancellation policy</strong>
              <p>
                Cancellations made at least 24 hours before the check-in date
                are eligible for a refund of 90% of the amount actually paid.
                Cancellations within 24 hours are not eligible for a refund.
              </p>
              <p>
                Final eligibility and refund amount will be determined by the
                server.
              </p>
            </div>

            <label className={styles.reasonLabel}>
              Reason for cancellation (optional)
            </label>

            <textarea
              className={styles.reasonInput}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Tell us why you are cancelling..."
              rows={3}
            />

            {cancelError && (
              <div className={styles.cancelError}>{cancelError}</div>
            )}

            <div className={styles.modalActions}>
              <button
                type="button"
                className={styles.keepButton}
                disabled={cancelling}
                onClick={() => {
                  setSelectedBooking(null);
                  setCancelReason("");
                  setCancelError("");
                }}
              >
                Keep Booking
              </button>

              <button
                type="button"
                className={styles.confirmCancelButton}
                disabled={cancelling}
                onClick={handleCancelBooking}
              >
                {cancelling ? "Processing..." : "Confirm Cancellation"}
              </button>
            </div>
          </div>
        </div>
      )}

      {cancelMessage && (
        <div className={styles.cancelSuccess}>
          {cancelMessage}
          <button
            type="button"
            onClick={() => setCancelMessage("")}
            aria-label="Dismiss message"
          >
            ×
          </button>
        </div>
      )}

      <footer className={styles.footer}>
        <Link to="/" className={styles.footerLogo}>
          Patnitop Hill<span>.</span>
        </Link>
        <p>A little closer to the mountains.</p>
      </footer>
    </main>
  );
}

export default BookingListPage;
