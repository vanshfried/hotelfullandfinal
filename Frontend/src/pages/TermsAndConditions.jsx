import { Link, useLocation } from "react-router-dom";
import styles from "./styles/TermsAndConditions.module.css";

export default function TermsAndConditions() {
  const location = useLocation();
  const returnTo = location.state?.returnTo || "/";

  return (
    <main className={styles.page}>
      <div className={styles.container}>
        <Link to={returnTo} className={styles.backLink}>
          ← Back to previous page
        </Link>

        <header className={styles.header}>
          <span className={styles.eyebrow}>PATNITOP HILLS</span>
          <h1>Terms & Conditions</h1>
          <p>
            We want every guest to enjoy a comfortable and pleasant stay. Please
            read these terms carefully before making a reservation.
          </p>
          <span>Last updated: December 2026</span>
        </header>

        <section className={styles.section}>
          <h2>01. Reservations & Booking Confirmation</h2>
          <ul>
            <li>
              A reservation is confirmed only after the required advance payment
              has been successfully received.
            </li>
            <li>
              Guests should carefully review their selected room, stay dates,
              guest count and add-ons before completing payment.
            </li>
            <li>
              The booking confirmation details should be retained and presented
              at check-in.
            </li>
            <li>
              Room availability is subject to confirmation by Patnitop Hills.
            </li>
          </ul>
        </section>

        <section className={styles.section}>
          <h2>02. Check-in & Check-out</h2>
          <div className={styles.timeGrid}>
            <div className={styles.timeCard}>
              <span>Check-in</span>
              <strong>11:00 AM</strong>
            </div>
            <div className={styles.timeCard}>
              <span>Check-out</span>
              <strong>12:00 PM</strong>
            </div>
          </div>
          <ul>
            <li>
              Guests are requested to follow the standard check-in and check-out
              timings.
            </li>
            <li>
              Early check-in and late check-out are subject to availability and
              prior approval from the property.
            </li>
            <li>
              Guests should contact the property in advance if they expect to
              arrive significantly later than planned.
            </li>
          </ul>
        </section>

        <section className={styles.section}>
          <h2>03. Payment Terms</h2>
          <p>
            To secure a reservation, a partial advance payment is required. The
            payment structure is as follows:
          </p>
          <ul>
            <li>
              <strong>At the time of booking:</strong> 50% of the room cost,
              calculated before GST, plus 100% of selected add-on charges.
            </li>
            <li>
              <strong>At check-in:</strong> The remaining 50% of the room cost,
              along with applicable GST and taxes.
            </li>
          </ul>
          <p>
            Guests are responsible for settling the outstanding balance at the
            property during check-in.
          </p>
        </section>

        <section className={styles.section}>
          <h2>04. Cancellation Policy</h2>
          <p>
            Guests may request cancellation of a confirmed reservation, subject
            to the following conditions:
          </p>

          <ul>
            <li>
              <strong>More than 24 hours before check-in:</strong> Eligible for
              a partial refund under our refund policy.
            </li>
            <li>
              <strong>Within 24 hours of check-in:</strong> Cancellations are
              not eligible for a refund.
            </li>
            <li>
              Only confirmed bookings can be cancelled through the online
              cancellation facility.
            </li>
            <li>
              Cancellation requests must be submitted through the booking
              platform or by contacting Patnitop Hills.
            </li>
            <li>
              Please provide your booking reference when requesting cancellation
              or assistance.
            </li>
          </ul>

          <p>
            The 24-hour cancellation deadline is calculated from midnight (12:00
            AM IST) at the beginning of the scheduled check-in date.
          </p>
        </section>

        <section className={styles.section}>
          <h2>05. Refund Policy</h2>

          <div className={styles.notice}>
            <strong>90% refund of the advance payment</strong>
            <p>
              Eligible cancellations receive 90% of the captured advance
              payment. The remaining 10% is retained as a cancellation fee.
            </p>
          </div>

          <ul>
            <li>
              <strong>Eligible cancellations:</strong> 90% of the captured
              payment is refundable when cancellation occurs more than 24 hours
              before the scheduled check-in date.
            </li>
            <li>
              <strong>Cancellation fee:</strong> 10% of the captured advance
              payment is retained.
            </li>
            <li>
              <strong>Late cancellations:</strong> No refund is available for
              cancellations within 24 hours of check-in.
            </li>
            <li>
              <strong>Refund method:</strong> Approved online refunds are
              initiated through Razorpay to the original payment method.
            </li>
            <li>
              <strong>Processing:</strong> Refund requests are subject to
              payment verification and processing. The refund status may remain
              pending until confirmation is received.
            </li>
            <li>
              <strong>Multiple payments:</strong> Bookings involving multiple
              captured payments may require manual refund processing.
            </li>
          </ul>

          <p>
            Online refund processing may be temporarily unavailable. In such
            cases, please contact Patnitop Hills for assistance.
          </p>
        </section>

        <section className={styles.section}>
          <h2>06. Guest Capacity & Occupancy</h2>
          <ul>
            <li>Each room has a defined maximum occupancy.</li>
            <li>
              The number of guests must not exceed the maximum capacity
              specified for the selected room.
            </li>
            <li>
              Guests should provide accurate information about the number of
              people staying at the property.
            </li>
            <li>
              Any change in guest count should be communicated to the property
              in advance.
            </li>
          </ul>
        </section>

        <section className={styles.section}>
          <h2>07. Guest Responsibilities</h2>
          <ul>
            <li>
              Guests are expected to respect the property, its staff and other
              guests.
            </li>
            <li>
              Guests should maintain cleanliness and take reasonable care of the
              room and property facilities.
            </li>
            <li>
              Any damage to property or furnishings should be reported to the
              management.
            </li>
            <li>
              Guests must comply with applicable laws and reasonable property
              instructions.
            </li>
          </ul>
        </section>

        <section className={styles.section}>
          <h2>08. Changes to Reservations</h2>
          <p>
            Requests to modify booking dates, room selection or guest details
            must be communicated to Patnitop Hills. All changes are subject to
            availability and confirmation by the property.
          </p>
        </section>

        <section className={styles.section}>
          <h2>09. Contact & Assistance</h2>
          <p>
            If you have questions about a reservation, cancellation, payment or
            refund, please contact us directly.
          </p>
          <div className={styles.contactCard}>
            <strong>Patnitop Hills</strong>
            <a href="tel:+917006165520">+91 70061 65520</a>
          </div>
        </section>

        <div className={styles.notice}>
          <strong>Acceptance of Terms</strong>
          <p>
            By proceeding with a reservation, guests acknowledge that they have
            read and agree to these Terms & Conditions.
          </p>
        </div>

        <footer className={styles.footer}>
          <Link to={returnTo} className={styles.continueButton}>
            Return to previous page
          </Link>
        </footer>
      </div>
    </main>
  );
}
