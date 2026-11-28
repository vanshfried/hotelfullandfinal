
import { Link, useLocation } from "react-router-dom";
import styles from "./styles/TermsAndConditions.module.css";

export default function TermsAndConditions() {
  const location = useLocation();

  // Return to the exact page and URL from which Terms was opened.
  const returnTo = location.state?.returnTo || "/";

  return (
    <main className={styles.page}>
      <div className={styles.container}>
        <Link to={returnTo} className={styles.backLink}>
          ← Back to previous page
        </Link>

        <header className={styles.header}>
          <span className={styles.eyebrow}> PATNITOP HILLS</span>
          <h1>Terms & Conditions</h1>
          <p>
            Please review the following terms before confirming your
            reservation with Patnitop Hills.
          </p>
        </header>

        <section className={styles.section}>
          <h2>01. Check-in and Check-out</h2>
          <div className={styles.timeGrid}>
            <div className={styles.timeCard}>
              <span>Check-in</span>
              <strong>12:00 PM</strong>
            </div>
            <div className={styles.timeCard}>
              <span>Check-out</span>
              <strong>11:00 AM</strong>
            </div>
          </div>
        </section>

        <section className={styles.section}>
          <h2>02. Payment Terms</h2>
          <p>
            A partial payment is required to confirm your booking.
            The payment is divided as follows:
          </p>
          <ul>
            <li>
              <strong>At the time of booking:</strong> 50% of the room
              cost, calculated before GST, plus 100% of the selected
              add-on charges.
            </li>
            <li>
              <strong>At hotel check-in:</strong> The remaining 50% of
              the room cost, along with applicable GST and taxes.
            </li>
          </ul>
        </section>

        <section className={styles.section}>
          <h2>03. Cancellation and Refunds</h2>
          <p>
            Guests can cancel their booking before check-in and receive
            a full refund.
          </p>
        </section>

        <section className={styles.section}>
          <h2>04. Guest Capacity</h2>
          <p>
            Each room has a specified maximum guest capacity. The
            number of guests included in a booking must not exceed
            the maximum capacity of the selected room.
          </p>
        </section>

        <div className={styles.notice}>
          <strong>Please note</strong>
          <p>
            These terms describe the policies currently provided by
            Patnitop Hills. Additional property policies may be communicated
            separately when applicable.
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
