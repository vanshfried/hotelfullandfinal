import { useEffect, useMemo, useState } from "react";

import { Link, useSearchParams, useLocation } from "react-router-dom";

import {
  roomsApi,
  availabilityApi,
  bookingApi,
  paymentsApi,
  addOnsApi,
} from "../services/api";

import styles from "./styles/BookingPage.module.css";

const getToday = () => {
  const date = new Date();

  const year = date.getFullYear();

  const month = String(date.getMonth() + 1).padStart(2, "0");

  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

const getTomorrow = () => {
  const date = new Date();

  date.setDate(date.getDate() + 1);

  const year = date.getFullYear();

  const month = String(date.getMonth() + 1).padStart(2, "0");

  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

const getCustomer = () => {
  try {
    return JSON.parse(localStorage.getItem("gsx_customer") || "null");
  } catch {
    return null;
  }
};

const formatPrice = (price) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",

    currency: "INR",

    maximumFractionDigits: 0,
  }).format(Number(price || 0));

const roomImages = {
  standard: "/images/standard.jpg",
  deluxe: "/images/deluxe.jpg",
  triple: "/images/triple.jpg",
  family: "/images/family-suite.jpg",
  default: "/images/room-default.jpg",
};

const getRoomImage = (room) => {
  const name = room.name.toLowerCase();

  if (name.includes("family")) return roomImages.family;
  if (room.maxOccupancy === 3) return roomImages.triple;
  if (name.includes("deluxe")) return roomImages.deluxe;
  if (name.includes("standard")) return roomImages.standard;

  return roomImages.default;
};

const loadRazorpayScript = () => {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);

      return;
    }

    const script = document.createElement("script");

    script.src = "https://checkout.razorpay.com/v1/checkout.js";

    script.onload = () => resolve(true);

    script.onerror = () => resolve(false);

    document.body.appendChild(script);
  });
};

function BookingPage() {
  const [searchParams] = useSearchParams();

  const roomTypeId = searchParams.get("roomTypeId");

  const customer = getCustomer();

  const [rooms, setRooms] = useState([]);

  const [availability, setAvailability] = useState([]);
  const [addOns, setAddOns] = useState([]);
  const [kitchenSelected, setKitchenSelected] = useState(false);
  const [loadingAddOns, setLoadingAddOns] = useState(true);

  const [checkIn, setCheckIn] = useState("");

  const [checkOut, setCheckOut] = useState("");

  const [quantity, setQuantity] = useState(1);

  const [guestsCount, setGuestsCount] = useState(1);

  const [guestName, setGuestName] = useState(customer?.name || "");

  const [guestEmail, setGuestEmail] = useState(customer?.email || "");

  const [guestPhone, setGuestPhone] = useState(customer?.phone || "");

  const [policyAccepted, setPolicyAccepted] = useState(false);

  const [loadingRooms, setLoadingRooms] = useState(true);

  const [availabilityStatus, setAvailabilityStatus] = useState("idle");

  const [submitting, setSubmitting] = useState(false);

  const [error, setError] = useState("");

  const [bookingResult, setBookingResult] = useState(null);

  const [pendingBooking, setPendingBooking] = useState(null);

  const location = useLocation();
  // Load the room categories.

  useEffect(() => {
    let cancelled = false;

    const loadRooms = async () => {
      try {
        const response = await roomsApi.getRooms();

        if (!response.success) {
          throw new Error("Unable to load room details.");
        }

        if (cancelled) return;

        setRooms(response.data || []);

        if (roomTypeId && response.data?.some((r) => r.id === roomTypeId)) {
          setQuantity(1);

          setGuestsCount(1);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message || "Unable to load room details.");
        }
      } finally {
        if (!cancelled) setLoadingRooms(false);
      }
    };

    loadRooms();

    return () => {
      cancelled = true;
    };
  }, [roomTypeId]);

  // Load active add-ons from the backend (including the real database ID).
  useEffect(() => {
    let cancelled = false;

    const loadAddOns = async () => {
      try {
        const response = await addOnsApi.getAddOns();
        if (!response.success) {
          throw new Error(response.message || "Unable to load add-ons.");
        }
        if (!cancelled) setAddOns(response.data || []);
      } catch (err) {
        if (!cancelled) setError(err.message || "Unable to load add-ons.");
      } finally {
        if (!cancelled) setLoadingAddOns(false);
      }
    };

    loadAddOns();
    return () => {
      cancelled = true;
    };
  }, []);

  // Only show the room the customer selected.

  const selectedRoom = useMemo(
    () => rooms.find((room) => room.id === roomTypeId),

    [rooms, roomTypeId],
  );

  const selectedAvailability = availability.find(
    (item) => item.roomTypeId === roomTypeId,
  );

  const nights =
    checkIn && checkOut && checkOut > checkIn
      ? Math.round(
          (new Date(`${checkOut}T00:00:00`) - new Date(`${checkIn}T00:00:00`)) /
            86400000,
        )
      : 0;

  const availableCount = selectedAvailability?.availableRooms ?? 0;

  // Automatically check availability when both dates are selected.

  useEffect(() => {
    if (!checkIn || !checkOut || checkOut <= checkIn) {
      setAvailability([]);

      setAvailabilityStatus("idle");

      return;
    }

    let cancelled = false;

    const loadAvailability = async () => {
      setAvailabilityStatus("loading");

      setError("");

      try {
        const response = await availabilityApi.check(checkIn, checkOut);

        if (!response.success) {
          throw new Error(response.message || "Availability check failed.");
        }

        if (cancelled) return;

        setAvailability(response.data || []);

        setAvailabilityStatus("ready");

        const currentRoom = response.data?.find(
          (item) => item.roomTypeId === roomTypeId,
        );

        if (currentRoom) {
          setQuantity((previous) =>
            Math.max(0, Math.min(previous, currentRoom.availableRooms)),
          );

          setGuestsCount((previous) =>
            Math.min(
              Math.max(previous, 1),

              Math.max(1, currentRoom.availableRooms) *
                currentRoom.maxOccupancy,
            ),
          );
        }
      } catch (err) {
        if (!cancelled) {
          setAvailabilityStatus("error");

          setError(err.message || "Unable to check availability.");
        }
      }
    };

    loadAvailability();

    return () => {
      cancelled = true;
    };
  }, [checkIn, checkOut, roomTypeId]);

  const estimatedSubtotal =
    selectedRoom && nights > 0
      ? Number(selectedRoom.pricePerNight) * quantity * nights
      : 0;

  const kitchenAddOn = addOns.find((item) =>
    item.name?.toLowerCase().includes("kitchen"),
  );

  const estimatedKitchenSubtotal =
    kitchenSelected && kitchenAddOn && nights > 0
      ? Number(kitchenAddOn.price) *
        (kitchenAddOn.billingUnit === "PER_NIGHT" ? nights : 1)
      : 0;

  const estimatedTotal = estimatedSubtotal + estimatedKitchenSubtotal;

  const startPayment = async (booking) => {
    const scriptLoaded = await loadRazorpayScript();

    if (!scriptLoaded) {
      throw new Error("Unable to load Razorpay Checkout. Please try again.");
    }

    // Create Razorpay order using the HTTP-only customer cookie.
    const orderResponse = await paymentsApi.createOrder(booking.bookingId);

    if (!orderResponse.success || !orderResponse.data?.orderId) {
      throw new Error(
        orderResponse.message || "Unable to create payment order.",
      );
    }

    const order = orderResponse.data;

    const options = {
      key: order.keyId,
      amount: order.amount,
      currency: order.currency,
      name: "Patnitop Hills",
      description: `Booking ${booking.bookingCode}`,
      order_id: order.orderId,

      prefill: {
        name: guestName.trim(),
        email: guestEmail.trim().toLowerCase(),
        contact: guestPhone,
      },

      theme: {
        color: "#1f2937",
      },

      handler: async (razorpayResponse) => {
        try {
          const verificationResponse = await paymentsApi.verify({
            razorpay_order_id: razorpayResponse.razorpay_order_id,
            razorpay_payment_id: razorpayResponse.razorpay_payment_id,
            razorpay_signature: razorpayResponse.razorpay_signature,
          });

          if (!verificationResponse.success) {
            throw new Error(
              verificationResponse.message || "Payment verification failed.",
            );
          }

          setBookingResult({
            ...booking,
            ...verificationResponse.data,
          });

          setPendingBooking(null);
          setError("");
        } catch (err) {
          setError(
            err.message ||
              "Payment verification failed. Please contact support if money was deducted.",
          );
        } finally {
          setSubmitting(false);
        }
      },

      modal: {
        ondismiss: () => {
          setSubmitting(false);
          setError(
            "Payment was not completed. Your room is still held temporarily. You can retry payment.",
          );
        },
      },
    };

    const razorpay = new window.Razorpay(options);

    razorpay.on("payment.failed", (response) => {
      setSubmitting(false);
      setError(
        response.error?.description || "Payment failed. Please try again.",
      );
    });

    razorpay.open();
  };

  const handleBooking = async (event) => {
    event.preventDefault();
    setError("");
    setSubmitting(true);

    try {
      let booking = pendingBooking;

      // Create a booking only once.
      if (!booking) {
        if (!selectedRoom) {
          throw new Error("The selected room could not be found.");
        }

        if (availabilityStatus !== "ready") {
          throw new Error(
            "Please select valid dates and wait for availability.",
          );
        }

        if (availableCount < 1 || quantity < 1 || quantity > availableCount) {
          throw new Error("Please select an available room quantity.");
        }

        if (
          guestsCount < quantity ||
          guestsCount > quantity * selectedRoom.maxOccupancy
        ) {
          throw new Error("Please check the number of guests.");
        }

        if (!/^[6-9]\d{9}$/.test(guestPhone)) {
          throw new Error("Enter a valid 10-digit Indian mobile number.");
        }

        if (!policyAccepted) {
          throw new Error("Please accept the booking policy.");
        }

        const bookingData = {
          guestName: guestName.trim(),
          guestEmail: guestEmail.trim().toLowerCase(),
          guestPhone,
          checkIn,
          checkOut,
          guestsCount,

          rooms: [
            {
              roomTypeId: selectedRoom.id,
              quantity,
              guestsCount,
            },
          ],

          addOns:
            kitchenSelected && kitchenAddOn
              ? [{ addOnId: kitchenAddOn.id, quantity: 1 }]
              : [],

          policyAccepted: true,
        };

        // Cookie is sent automatically by apiRequest.
        const response = await bookingApi.create(bookingData);

        if (!response.success) {
          throw new Error(response.message || "Booking failed.");
        }

        booking = response.data;
        setPendingBooking(booking);
      }

      // Open Razorpay for this booking.
      await startPayment(booking);
    } catch (err) {
      setError(err.message || "Unable to start payment.");
      setSubmitting(false);
    }
  };

  if (bookingResult) {
    return (
      <main className={styles.page}>
        <section className={styles.confirmation}>
          <div className={styles.successIcon}>✓</div>

          <span className={styles.eyebrow}>BOOKING CONFIRMED</span>

          <h1>Your stay is confirmed!</h1>

          <p>
            Your advance payment was successful and your reservation is
            confirmed.
          </p>

          <div className={styles.confirmationDetails}>
            <div>
              <span>Booking code</span>

              <strong>{bookingResult.bookingCode}</strong>
            </div>

            <div>
              <span>Total amount</span>

              <strong>{formatPrice(bookingResult.totalAmount)}</strong>
            </div>

            <div>
              <span>Advance payment</span>

              <strong>{formatPrice(bookingResult.advanceAmount)}</strong>
            </div>

            <div>
              <span>Balance</span>

              <strong>{formatPrice(bookingResult.balanceAmount)}</strong>
            </div>
          </div>

          <p className={styles.paymentNote}>
            Payment successful. Your remaining balance is payable at the
            property.
          </p>

          <Link to="/" className={styles.primaryButton}>
            Back to homepage
          </Link>
        </section>
      </main>
    );
  }

  if (!loadingRooms && roomTypeId && !selectedRoom) {
    return (
      <main className={styles.page}>
        <section className={styles.confirmation}>
          <h1>Room not found</h1>

          <p>This room category may no longer be available.</p>

          <Link to="/" className={styles.primaryButton}>
            Explore other rooms
          </Link>
        </section>
      </main>
    );
  }

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <Link to="/" className={styles.logo}>
          Patnitop Hills<span>.</span>
        </Link>

        <span>Secure booking</span>
      </header>

      <div className={styles.container}>
        <Link to="/" className={styles.backLink}>
          ← Back to rooms
        </Link>

        <div className={styles.pageHeading}>
          <span className={styles.eyebrow}>RESERVE YOUR STAY</span>

          <h1>Book your room</h1>

          <p>Choose your dates and complete your reservation.</p>
        </div>

        {error && <div className={styles.errorMessage}>{error}</div>}

        {loadingRooms ? (
          <div className={styles.section}>Loading room details...</div>
        ) : selectedRoom ? (
          <>
            {/* Selected room */}

            <section className={styles.roomCard}>
              <div className={styles.roomImage}>
                <img
                  src={getRoomImage(selectedRoom)}
                  alt={`${selectedRoom.name} at Patnitop Hills`}
                  onError={(event) => {
                    if (!event.currentTarget.src.endsWith("room-default.jpg")) {
                      event.currentTarget.src = roomImages.default;
                    }
                  }}
                />
              </div>

              <div className={styles.roomDetails}>
                <div>
                  <span className={styles.eyebrow}>YOUR SELECTED ROOM</span>

                  <h2>{selectedRoom.name}</h2>

                  <p>{selectedRoom.description}</p>

                  <span>
                    Maximum {selectedRoom.maxOccupancy} guests per room
                  </span>
                </div>

                <div className={styles.roomPrice}>
                  <strong>{formatPrice(selectedRoom.pricePerNight)}</strong>

                  <span>per night</span>
                </div>
              </div>
            </section>

            {/* Dates */}

            <section className={styles.section}>
              <div className={styles.sectionTitle}>
                <span>01</span>

                <div>
                  <h2>Select your stay dates</h2>

                  <p>Availability updates automatically.</p>
                </div>
              </div>

              <div className={styles.dateGrid}>
                <label>
                  Check-in
                  <input
                    type="date"
                    min={getToday()}
                    value={checkIn}
                    onChange={(event) => {
                      setCheckIn(event.target.value);

                      setAvailability([]);
                    }}
                  />
                </label>

                <label>
                  Check-out
                  <input
                    type="date"
                    min={checkIn || getTomorrow()}
                    value={checkOut}
                    onChange={(event) => {
                      setCheckOut(event.target.value);

                      setAvailability([]);
                    }}
                  />
                </label>
              </div>

              {availabilityStatus === "loading" && (
                <p className={styles.statusText}>
                  Checking room availability...
                </p>
              )}

              {availabilityStatus === "ready" && (
                <p
                  className={
                    availableCount > 0 ? styles.available : styles.unavailable
                  }
                >
                  {availableCount > 0
                    ? `${availableCount} room(s) available for your dates`
                    : "Sorry, this room is fully booked for these dates."}
                </p>
              )}

              {availabilityStatus === "idle" && (
                <p className={styles.statusText}>
                  Select both dates to see available rooms.
                </p>
              )}
            </section>

            {/* Quantity and guests */}

            <section className={styles.section}>
              <div className={styles.sectionTitle}>
                <span>02</span>

                <div>
                  <h2>Rooms and guests</h2>

                  <p>Choose how many rooms you need.</p>
                </div>
              </div>

              <div className={styles.selectionGrid}>
                <label>
                  Number of rooms
                  <select
                    value={quantity}
                    disabled={
                      availabilityStatus !== "ready" || availableCount === 0
                    }
                    onChange={(event) => {
                      const nextQuantity = Number(event.target.value);

                      setQuantity(nextQuantity);

                      setGuestsCount((previous) =>
                        Math.max(previous, nextQuantity),
                      );
                    }}
                  >
                    {Array.from(
                      { length: availableCount },

                      (_, index) => index + 1,
                    ).map((number) => (
                      <option key={number} value={number}>
                        {number} {number === 1 ? "room" : "rooms"}
                      </option>
                    ))}

                    {availableCount === 0 && (
                      <option value={1}>No rooms available</option>
                    )}
                  </select>
                </label>

                <label>
                  Total guests
                  <input
                    type="number"
                    min={quantity}
                    max={quantity * selectedRoom.maxOccupancy}
                    value={guestsCount}
                    disabled={
                      availabilityStatus !== "ready" || availableCount === 0
                    }
                    onChange={(event) =>
                      setGuestsCount(Number(event.target.value))
                    }
                  />
                </label>
              </div>

              <p className={styles.statusText}>
                {selectedRoom.maxOccupancy} guests maximum per room.
              </p>
            </section>

            {/* Guest details */}

            <section className={styles.section}>
              <div className={styles.sectionTitle}>
                <span>03</span>

                <div>
                  <h2>Guest details</h2>

                  <p>Who will be staying with us?</p>
                </div>
              </div>

              <div className={styles.guestGrid}>
                <label>
                  Full name
                  <input
                    type="text"
                    value={guestName}
                    onChange={(event) => setGuestName(event.target.value)}
                    placeholder="Full name"
                    minLength={2}
                    maxLength={100}
                    required
                  />
                </label>

                <label>
                  Email address
                  <input
                    type="email"
                    value={guestEmail}
                    onChange={(event) => setGuestEmail(event.target.value)}
                    placeholder="Email address"
                    required
                  />
                </label>

                <label>
                  Mobile number
                  <div className={styles.phoneField}>
                    <span>+91</span>

                    <input
                      type="tel"
                      value={guestPhone}
                      onChange={(event) =>
                        setGuestPhone(
                          event.target.value.replace(/\D/g, "").slice(0, 10),
                        )
                      }
                      placeholder="10-digit mobile number"
                      maxLength={10}
                      required
                    />
                  </div>
                </label>
              </div>
            </section>

            {/* Optional add-ons */}

            {/* Optional add-ons */}
            <section className={styles.section}>
              <div className={styles.sectionTitle}>
                <span>04</span>
                <div>
                  <h2>Enhance your stay</h2>
                  <p>Optional services to make your stay more comfortable.</p>
                </div>
              </div>

              {loadingAddOns ? (
                <p className={styles.statusText}>
                  Loading available services...
                </p>
              ) : kitchenAddOn ? (
                <label
                  className={`${styles.addOnCard} ${
                    kitchenSelected ? styles.addOnCardSelected : ""
                  } ${pendingBooking ? styles.addOnCardDisabled : ""}`}
                >
                  <input
                    className={styles.addOnCheckbox}
                    type="checkbox"
                    checked={kitchenSelected}
                    disabled={Boolean(pendingBooking)}
                    onChange={(event) =>
                      setKitchenSelected(event.target.checked)
                    }
                    aria-label={`Add ${kitchenAddOn.name} to this booking`}
                  />

                  <span className={styles.addOnIndicator} aria-hidden="true">
                    {kitchenSelected ? "✓" : "+"}
                  </span>

                  <span className={styles.addOnDetails}>
                    <strong className={styles.addOnName}>
                      {kitchenAddOn.name}
                    </strong>

                    <span className={styles.addOnDescription}>
                      {kitchenAddOn.description}
                    </span>

                    <span className={styles.addOnBilling}>
                      {kitchenAddOn.billingUnit === "PER_NIGHT"
                        ? "Charged per night"
                        : "One-time charge"}
                    </span>
                  </span>

                  <span className={styles.addOnPrice}>
                    {formatPrice(kitchenAddOn.price)}
                    <small>
                      {kitchenAddOn.billingUnit === "PER_NIGHT"
                        ? "/ night"
                        : "one-time"}
                    </small>
                  </span>
                </label>
              ) : (
                <p className={styles.statusText}>
                  No optional services are available right now.
                </p>
              )}

              {pendingBooking && (
                <p className={styles.statusText}>
                  Add-ons cannot be changed while retrying payment for this
                  booking.
                </p>
              )}
            </section>

            {/* Price summary */}
            <section className={styles.summary}>
              <div className={styles.sectionTitle}>
                <span>05</span>

                <div>
                  <h2>Price summary</h2>

                  <p>Review your estimated room and optional add-on charges.</p>
                </div>
              </div>

              <div className={styles.summaryLine}>
                <span>Room</span>

                <strong>{selectedRoom.name}</strong>
              </div>

              <div className={styles.summaryLine}>
                <span>Stay duration</span>

                <strong>{nights ? `${nights} nights` : "—"}</strong>
              </div>

              <div className={styles.summaryLine}>
                <span>Rooms × nights</span>

                <strong>
                  {quantity} × {nights || 0}
                </strong>
              </div>

              <div className={styles.summaryLine}>
                <span>Room subtotal</span>
                <strong>{formatPrice(estimatedSubtotal)}</strong>
              </div>

              {kitchenSelected && kitchenAddOn && (
                <div className={styles.summaryLine}>
                  <span>Kitchen add-on ({nights || 0} nights)</span>
                  <strong>{formatPrice(estimatedKitchenSubtotal)}</strong>
                </div>
              )}

              <div className={styles.summaryTotal}>
                <span>Estimated total before any applicable GST</span>
                <strong>{formatPrice(estimatedTotal)}</strong>
              </div>

              <p className={styles.priceNote}>
                This is an estimate. The server calculates the final amount,
                applicable GST and 50% advance before payment.
              </p>

              <label className={styles.policy}>
                <input
                  type="checkbox"
                  checked={policyAccepted}
                  onChange={(event) => setPolicyAccepted(event.target.checked)}
                />

                <span>
                  I agree to the booking{" "}
                  <Link
                    to="/terms-and-conditions"
                    state={{
                      returnTo: location.pathname + location.search,
                    }}
                  >
                    Terms & Conditions
                  </Link>{" "}
                  and cancellation policy.
                </span>
              </label>

              <button
                type="button"
                className={styles.primaryButton}
                onClick={handleBooking}
                disabled={
                  submitting ||
                  (!pendingBooking &&
                    (availabilityStatus !== "ready" ||
                      availableCount === 0 ||
                      quantity < 1))
                }
              >
                {submitting
                  ? "Processing..."
                  : pendingBooking
                    ? "Retry payment"
                    : "Continue to payment"}
              </button>

              <p className={styles.secureNote}>
                Your room will be held for 15 minutes after booking creation.
              </p>
            </section>
          </>
        ) : null}
      </div>
    </main>
  );
}

export default BookingPage;
