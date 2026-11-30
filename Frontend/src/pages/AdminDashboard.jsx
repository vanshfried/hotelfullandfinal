
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import styles from "./styles/AdminDashboard.module.css";
import { adminApi } from "../services/api";

const STATUS_LABEL = {
  AVAILABLE: "Available",
  OCCUPIED: "Occupied",
  HELD: "Payment pending",
  OUT_OF_SERVICE: "Out of service",
  CONFIRMED: "Confirmed",
  CHECKED_IN: "Checked in",
  CHECKED_OUT: "Checked out",
  NO_SHOW: "No show",
};

const formatDate = (date) =>
  new Date(date).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

const money = (amount) =>
  `₹${Number(amount || 0).toLocaleString("en-IN")}`;

const AdminDashboard = () => {
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState("bookings");

  const [rooms, setRooms] = useState([]);
  const [summary, setSummary] = useState(null);
  const [roomTypes, setRoomTypes] = useState([]);

  const [bookings, setBookings] = useState([]);
  const [selectedBooking, setSelectedBooking] = useState(null);

  const [loading, setLoading] = useState(true);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [busyId, setBusyId] = useState(null);
  const [adding, setAdding] = useState(false);

  const [newRoom, setNewRoom] = useState({
    roomNumber: "",
    roomTypeId: "",
  });

  const handleError = useCallback(
    (err) => {
      if (err.status === 401 || err.status === 403) {
        adminApi.logout().catch(() => {});
        localStorage.removeItem("gsx_admin_token");
        navigate("/admin/login", { replace: true });
        return;
      }

      setError(err.message || "Something went wrong.");
    },
    [navigate]
  );

  const logout = async () => {
    try {
      await adminApi.logout();
    } catch (err) {
      console.error("Logout failed:", err);
    } finally {
      localStorage.removeItem("gsx_admin_token");
      navigate("/admin/login", { replace: true });
    }
  };

  const loadRooms = useCallback(async () => {
    const response = await adminApi.getRooms();
    setRooms(response.data || []);
    setSummary(response.summary || null);
  }, []);

  const loadBookings = useCallback(async () => {
    const response = await adminApi.getBookings();
    setBookings(response.data || []);
  }, []);

  const refreshAll = useCallback(async () => {
    setError("");
    setNotice("");

    try {
      await Promise.all([loadRooms(), loadBookings()]);
    } catch (err) {
      handleError(err);
    }
  }, [loadRooms, loadBookings, handleError]);

  useEffect(() => {
    let cancelled = false;

    const init = async () => {
      try {
        const [roomsResponse, typesResponse, bookingsResponse] =
          await Promise.all([
            adminApi.getRooms(),
            adminApi.getRoomTypes(),
            adminApi.getBookings(),
          ]);

        if (cancelled) return;

        setRooms(roomsResponse.data || []);
        setSummary(roomsResponse.summary || null);
        setRoomTypes(typesResponse.data || []);
        setBookings(bookingsResponse.data || []);

        setNewRoom((prev) => ({
          ...prev,
          roomTypeId: typesResponse.data?.[0]?.id || "",
        }));
      } catch (err) {
        if (!cancelled) handleError(err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    init();

    return () => {
      cancelled = true;
    };
  }, [handleError]);

  const openBooking = async (booking) => {
    setSelectedBooking(booking);
    setDetailsLoading(true);
    setError("");

    try {
      const response = await adminApi.getBookingById(booking.id);
      setSelectedBooking(response.data);
    } catch (err) {
      handleError(err);
    } finally {
      setDetailsLoading(false);
    }
  };

  const checkIn = async (booking) => {
    if (!window.confirm(`Check in ${booking.guestName}?`)) return;

    setBusyId(booking.id);
    setError("");
    setNotice("");

    try {
      const response = await adminApi.checkInBooking(booking.id);

      setSelectedBooking(response.data);
      await loadBookings();

      setNotice("Guest checked in successfully.");
    } catch (err) {
      handleError(err);
    } finally {
      setBusyId(null);
    }
  };

  const endReservation = async (booking) => {
    const isCheckedIn = booking.status === "CHECKED_IN";

    const message = isCheckedIn
      ? `End the reservation for ${booking.guestName} and make all assigned rooms vacant?`
      : `End this reservation as NO SHOW and release all assigned rooms?`;

    if (!window.confirm(message)) return;

    setBusyId(booking.id);
    setError("");
    setNotice("");

    try {
      await adminApi.endReservation(booking.id);

      setSelectedBooking(null);
      await Promise.all([loadBookings(), loadRooms()]);

      setNotice(
        isCheckedIn
          ? "Reservation ended. All assigned rooms have been released."
          : "Booking marked as no-show. All assigned rooms have been released."
      );
    } catch (err) {
      handleError(err);
    } finally {
      setBusyId(null);
    }
  };

  const toggleActive = async (room) => {
    if (
      room.isActive &&
      room.upcomingBookings > 0 &&
      !window.confirm(
        `Room ${room.roomNumber} has ${room.upcomingBookings} upcoming booking(s). Disabling it only hides it from new bookings. Continue?`
      )
    ) {
      return;
    }

    setBusyId(room.id);

    try {
      await adminApi.updateRoom(room.id, {
        isActive: !room.isActive,
      });

      await loadRooms();
    } catch (err) {
      handleError(err);
    } finally {
      setBusyId(null);
    }
  };

  const removeRoom = async (room) => {
    if (!window.confirm(`Delete room ${room.roomNumber}?`)) return;

    setBusyId(room.id);

    try {
      await adminApi.deleteRoom(room.id);
      await loadRooms();
    } catch (err) {
      handleError(err);
    } finally {
      setBusyId(null);
    }
  };

  const addRoom = async (e) => {
    e.preventDefault();
    setAdding(true);
    setError("");

    try {
      await adminApi.addRoom(newRoom);

      setNewRoom((prev) => ({
        ...prev,
        roomNumber: "",
      }));

      await loadRooms();
      setNotice("Room added successfully.");
    } catch (err) {
      handleError(err);
    } finally {
      setAdding(false);
    }
  };

  if (loading) {
    return <div className={styles.loading}>Loading admin dashboard...</div>;
  }

  return (
    <div className={styles.layout}>
      <aside className={styles.sidebar}>
        <div className={styles.brand}>
          <span className={styles.brandMark}>H</span>
          <div>
            <strong>HOMESTAY</strong>
            <span>ADMIN PANEL</span>
          </div>
        </div>

        <div className={styles.navLabel}>MANAGEMENT</div>

        <button
          className={`${styles.navItem} ${
            activeTab === "bookings" ? styles.navActive : ""
          }`}
          onClick={() => {
            setActiveTab("bookings");
            setSelectedBooking(null);
          }}
        >
          <span>▦</span> Bookings
          <span className={styles.navCount}>{bookings.length}</span>
        </button>

        <button
          className={`${styles.navItem} ${
            activeTab === "rooms" ? styles.navActive : ""
          }`}
          onClick={() => {
            setActiveTab("rooms");
            setSelectedBooking(null);
          }}
        >
          <span>▤</span> Room management
        </button>

        <div className={styles.sidebarBottom}>
          <button className={styles.logoutBtn} onClick={logout}>
            ↗ Sign out
          </button>
        </div>
      </aside>

      <main className={styles.main}>
        <header className={styles.topbar}>
          <div>
            <span className={styles.eyebrow}>PROPERTY MANAGEMENT</span>
            <h1>
              {selectedBooking
                ? "Booking details"
                : activeTab === "bookings"
                ? "Bookings"
                : "Room management"}
            </h1>
          </div>

          <button className={styles.refreshBtn} onClick={refreshAll}>
            ↻ Refresh
          </button>
        </header>

        {error && <div className={styles.error}>{error}</div>}
        {notice && <div className={styles.notice}>{notice}</div>}

        {!selectedBooking && (
          <section className={styles.stats}>
            <div className={styles.statCard}>
              <span>Total rooms</span>
              <strong>{summary?.total ?? rooms.length}</strong>
            </div>
            <div className={styles.statCard}>
              <span>Available</span>
              <strong>{summary?.available ?? 0}</strong>
            </div>
            <div className={styles.statCard}>
              <span>Occupied</span>
              <strong>{summary?.occupied ?? 0}</strong>
            </div>
            <div className={styles.statCard}>
              <span>Active bookings</span>
              <strong>{bookings.length}</strong>
            </div>
          </section>
        )}

        {activeTab === "bookings" && (
          <section className={styles.content}>
            {selectedBooking ? (
              <div className={styles.detailPage}>
                <button
                  className={styles.backBtn}
                  onClick={() => setSelectedBooking(null)}
                >
                  ← Back to bookings
                </button>

                {detailsLoading ? (
                  <p>Loading booking details...</p>
                ) : (
                  <>
                    <div className={styles.detailHeader}>
                      <div>
                        <span className={styles.eyebrow}>BOOKING REFERENCE</span>
                        <h2>{selectedBooking.bookingCode}</h2>
                      </div>
                      <span
                        className={`${styles.badge} ${
                          styles[selectedBooking.status]
                        }`}
                      >
                        {STATUS_LABEL[selectedBooking.status] ||
                          selectedBooking.status}
                      </span>
                    </div>

                    <div className={styles.detailGrid}>
                      <div className={styles.panel}>
                        <h3>Guest information</h3>
                        <p><strong>Name:</strong> {selectedBooking.guestName}</p>
                        <p><strong>Email:</strong> {selectedBooking.guestEmail}</p>
                        <p><strong>Phone:</strong> {selectedBooking.guestPhone}</p>
                        <p><strong>Guests:</strong> {selectedBooking.guestsCount}</p>
                      </div>

                      <div className={styles.panel}>
                        <h3>Stay details</h3>
                        <p><strong>Check-in:</strong> {formatDate(selectedBooking.checkIn)}</p>
                        <p><strong>Check-out:</strong> {formatDate(selectedBooking.checkOut)}</p>
                        <p><strong>Rooms:</strong></p>
                        {selectedBooking.bookingRooms?.map((item) => (
                          <p key={item.id}>
                            Room {item.room?.roomNumber || "—"} ·{" "}
                            {item.room?.roomType?.name || "Room"}
                          </p>
                        ))}
                      </div>

                      <div className={styles.panel}>
                        <h3>Payment summary</h3>
                        <p><strong>Total:</strong> {money(selectedBooking.totalAmount)}</p>
                        <p><strong>Advance:</strong> {money(selectedBooking.advanceAmount)}</p>
                        <p><strong>Remaining balance:</strong> {money(selectedBooking.balanceAmount)}</p>
                        <p className={styles.muted}>
                          Remaining balance is collected outside this system.
                        </p>
                      </div>

                      <div className={styles.panel}>
                        <h3>Payment history</h3>
                        {selectedBooking.payments?.length ? (
                          selectedBooking.payments.map((payment) => (
                            <div className={styles.paymentRow} key={payment.id}>
                              <div>
                                <strong>{payment.purpose}</strong>
                                <span>{payment.method} · {payment.status}</span>
                              </div>
                              <strong>{money(payment.amount)}</strong>
                            </div>
                          ))
                        ) : (
                          <p>No payment records.</p>
                        )}
                      </div>
                    </div>

                    {selectedBooking.addOns?.length > 0 && (
                      <div className={styles.panel}>
                        <h3>Add-ons</h3>
                        {selectedBooking.addOns.map((item, index) => (
                          <p key={index}>
                            {item.name} × {item.quantity} — {money(item.totalPrice)}
                          </p>
                        ))}
                      </div>
                    )}

                    <div className={styles.actionPanel}>
                      <h3>Reservation actions</h3>

                      {selectedBooking.status === "CONFIRMED" && (
                        <button
                          className={styles.primaryBtn}
                          disabled={busyId === selectedBooking.id}
                          onClick={() => checkIn(selectedBooking)}
                        >
                          {busyId === selectedBooking.id
                            ? "Processing..."
                            : "✓ Mark check-in"}
                        </button>
                      )}

                      {["CONFIRMED", "CHECKED_IN"].includes(
                        selectedBooking.status
                      ) && (
                        <button
                          className={styles.dangerBtn}
                          disabled={busyId === selectedBooking.id}
                          onClick={() => endReservation(selectedBooking)}
                        >
                          {selectedBooking.status === "CHECKED_IN"
                            ? "End reservation & make vacant"
                            : "End reservation / mark no-show"}
                        </button>
                      )}

                      {selectedBooking.status === "CHECKED_OUT" && (
                        <p>This reservation has already been checked out.</p>
                      )}

                      {selectedBooking.status === "NO_SHOW" && (
                        <p>This booking has been marked as a no-show.</p>
                      )}
                    </div>
                  </>
                )}
              </div>
            ) : (
              <>
                <div className={styles.sectionHeading}>
                  <div>
                    <h2>Active bookings</h2>
                    <p>Confirmed reservations and currently checked-in guests.</p>
                  </div>
                  <span>{bookings.length} bookings</span>
                </div>

                {bookings.length === 0 ? (
                  <div className={styles.empty}>
                    <h3>No active bookings</h3>
                    <p>Confirmed bookings will appear here.</p>
                  </div>
                ) : (
                  <div className={styles.bookingList}>
                    {bookings.map((booking) => (
                      <article className={styles.bookingCard} key={booking.id}>
                        <div className={styles.bookingTop}>
                          <div>
                            <span className={styles.eyebrow}>
                              {booking.bookingCode}
                            </span>
                            <h3>{booking.guestName}</h3>
                            <p>{booking.guestPhone}</p>
                          </div>

                          <span
                            className={`${styles.badge} ${
                              styles[booking.status]
                            }`}
                          >
                            {STATUS_LABEL[booking.status] || booking.status}
                          </span>
                        </div>

                        <div className={styles.bookingInfo}>
                          <div>
                            <span>CHECK-IN</span>
                            <strong>{formatDate(booking.checkIn)}</strong>
                          </div>
                          <div>
                            <span>CHECK-OUT</span>
                            <strong>{formatDate(booking.checkOut)}</strong>
                          </div>
                          <div>
                            <span>ROOMS</span>
                            <strong>
                              {booking.bookingRooms?.map(
                                (item) => item.room?.roomNumber
                              ).filter(Boolean).join(", ") || "—"}
                            </strong>
                          </div>
                        </div>

                        <div className={styles.bookingBottom}>
                          <span>
                            Advance paid: {money(booking.advanceAmount)}
                          </span>
                          <button
                            className={styles.secondaryBtn}
                            onClick={() => openBooking(booking)}
                          >
                            View details →
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </>
            )}
          </section>
        )}

        {activeTab === "rooms" && (
          <section className={styles.content}>
            <div className={styles.sectionHeading}>
              <div>
                <h2>Room management</h2>
                <p>Add rooms and manage their availability.</p>
              </div>
              <span>{rooms.length} rooms</span>
            </div>

            <form className={styles.addForm} onSubmit={addRoom}>
              <h3>Add a room</h3>
              <div className={styles.addRow}>
                <input
                  placeholder="Room number"
                  value={newRoom.roomNumber}
                  onChange={(e) =>
                    setNewRoom((prev) => ({
                      ...prev,
                      roomNumber: e.target.value,
                    }))
                  }
                  required
                />

                <select
                  value={newRoom.roomTypeId}
                  onChange={(e) =>
                    setNewRoom((prev) => ({
                      ...prev,
                      roomTypeId: e.target.value,
                    }))
                  }
                  required
                >
                  {roomTypes.map((type) => (
                    <option key={type.id} value={type.id}>
                      {type.name} ({money(type.basePrice)})
                    </option>
                  ))}
                </select>

                <button
                  type="submit"
                  className={styles.primaryBtn}
                  disabled={adding || roomTypes.length === 0}
                >
                  {adding ? "Adding..." : "Add room"}
                </button>
              </div>
            </form>

            <div className={styles.roomGrid}>
              {rooms.map((room) => (
                <article className={styles.roomCard} key={room.id}>
                  <div className={styles.bookingTop}>
                    <div>
                      <h3>Room {room.roomNumber}</h3>
                      <p>{room.roomType?.name}</p>
                    </div>
                    <span
                      className={`${styles.badge} ${styles[room.status]}`}
                    >
                      {STATUS_LABEL[room.status] || room.status}
                    </span>
                  </div>

                  {room.currentGuest && (
                    <div className={styles.guestInfo}>
                      <strong>{room.currentGuest.name}</strong>
                      <span>{room.currentGuest.phone}</span>
                      <span>
                        {formatDate(room.currentGuest.checkIn)} →{" "}
                        {formatDate(room.currentGuest.checkOut)}
                      </span>
                    </div>
                  )}

                  {room.upcomingBookings > 0 && (
                    <p className={styles.muted}>
                      {room.upcomingBookings} upcoming booking(s)
                    </p>
                  )}

                  <div className={styles.roomActions}>
                    <button
                      className={styles.secondaryBtn}
                      disabled={busyId === room.id}
                      onClick={() => toggleActive(room)}
                    >
                      {room.isActive
                        ? "Set out of service"
                        : "Put back in service"}
                    </button>
                    <button
                      className={styles.dangerBtn}
                      disabled={busyId === room.id}
                      onClick={() => removeRoom(room)}
                    >
                      Delete
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
};

export default AdminDashboard;
