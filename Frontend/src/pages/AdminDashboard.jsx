import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import styles from "./styles/AdminDashboard.module.css";
import { adminApi } from "../services/api";

import AdminBookings from "../components/admin/AdminBookings";
import BookingDetails from "../components/admin/BookingDetails";
import AdminRooms from "../components/Admin/AdminRooms";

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

const money = (amount) => `₹${Number(amount || 0).toLocaleString("en-IN")}`;

const AdminDashboard = () => {
  const navigate = useNavigate();

  // Navigation
  const [activeTab, setActiveTab] = useState("bookings");

  // Dashboard data
  const [rooms, setRooms] = useState([]);
  const [summary, setSummary] = useState(null);
  const [roomTypes, setRoomTypes] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [selectedBooking, setSelectedBooking] = useState(null);

  // UI state
  const [loading, setLoading] = useState(true);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [adding, setAdding] = useState(false);
  const [savingPrice, setSavingPrice] = useState(false);
  const [editingPriceId, setEditingPriceId] = useState(null);
  const [newPrice, setNewPrice] = useState("");
  // Add-room form
  const [newRoom, setNewRoom] = useState({
    roomNumber: "",
    roomTypeId: "",
  });

  // --------------------------------------------------
  // AUTHENTICATION / ERROR HANDLING
  // --------------------------------------------------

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
    [navigate],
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

  // --------------------------------------------------
  // DATA LOADING
  // --------------------------------------------------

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

  // --------------------------------------------------
  // INITIAL LOAD
  // --------------------------------------------------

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

  // --------------------------------------------------
  // BOOKING ACTIONS
  // --------------------------------------------------

  const openBooking = async (booking) => {
    setSelectedBooking(booking);
    setDetailsLoading(true);
    setError("");
    setNotice("");

    try {
      const response = await adminApi.getBookingById(booking.id);
      setSelectedBooking(response.data);
    } catch (err) {
      handleError(err);
    } finally {
      setDetailsLoading(false);
    }
  };

  const openBookingById = (bookingId) => {
    const booking = bookings.find((item) => item.id === bookingId);

    if (booking) {
      openBooking(booking);
    }
  };

  const backToBookings = () => {
    setSelectedBooking(null);
    setError("");
    setNotice("");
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
      : "End this reservation as NO SHOW and release all assigned rooms?";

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
          : "Booking marked as no-show. All assigned rooms have been released.",
      );
    } catch (err) {
      handleError(err);
    } finally {
      setBusyId(null);
    }
  };

  // --------------------------------------------------
  // ROOM ACTIONS
  // --------------------------------------------------

  const toggleActive = async (room) => {
    if (
      room.isActive &&
      room.upcomingBookings > 0 &&
      !window.confirm(
        `Room ${room.roomNumber} has ${room.upcomingBookings} upcoming booking(s). Disabling it only hides it from new bookings. Continue?`,
      )
    ) {
      return;
    }

    setBusyId(room.id);
    setError("");
    setNotice("");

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
    setError("");
    setNotice("");

    try {
      await adminApi.deleteRoom(room.id);
      await loadRooms();

      setNotice(`Room ${room.roomNumber} deleted successfully.`);
    } catch (err) {
      handleError(err);
    } finally {
      setBusyId(null);
    }
  };

  const addRoom = async (event) => {
    event.preventDefault();

    setAdding(true);
    setError("");
    setNotice("");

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
  const updateRoomPrice = async (roomTypeId) => {
    const price = Number(newPrice);

    if (!Number.isFinite(price) || price <= 0) {
      setError("Enter a valid price greater than zero.");
      return;
    }

    setSavingPrice(true);
    setError("");
    setNotice("");

    try {
      const response = await adminApi.updateRoomTypePrice(roomTypeId, {
        basePrice: price,
      });

      setRoomTypes((prev) =>
        prev.map((roomType) =>
          roomType.id === roomTypeId ? response.data : roomType,
        ),
      );

      setEditingPriceId(null);
      setNewPrice("");
      setNotice("Room price updated successfully.");
    } catch (err) {
      handleError(err);
    } finally {
      setSavingPrice(false);
    }
  };

  // --------------------------------------------------
  // NAVIGATION
  // --------------------------------------------------

  const changeTab = (tab) => {
    setActiveTab(tab);
    setSelectedBooking(null);
    setError("");
    setNotice("");
  };

  // --------------------------------------------------
  // LOADING
  // --------------------------------------------------

  if (loading) {
    return <div className={styles.loading}>Loading admin dashboard...</div>;
  }

  // --------------------------------------------------
  // DASHBOARD UI
  // --------------------------------------------------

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
          onClick={() => changeTab("bookings")}
        >
          <span>▦</span>
          Bookings
          <span className={styles.navCount}>{bookings.length}</span>
        </button>

        <button
          className={`${styles.navItem} ${
            activeTab === "rooms" ? styles.navActive : ""
          }`}
          onClick={() => changeTab("rooms")}
        >
          <span>▤</span>
          Room management
        </button>
        <button
          className={`${styles.navItem} ${
            activeTab === "pricing" ? styles.navActive : ""
          }`}
          onClick={() => changeTab("pricing")}
        >
          <span>₹</span>
          Room Types & Pricing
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
                  : activeTab === "rooms"
                    ? "Room management"
                    : "Room Types & Pricing"}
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

        {/* BOOKINGS PAGE */}
        {activeTab === "bookings" && (
          <section className={styles.content}>
            {selectedBooking ? (
              <BookingDetails
                selectedBooking={selectedBooking}
                detailsLoading={detailsLoading}
                busyId={busyId}
                onBack={backToBookings}
                onCheckIn={() => checkIn(selectedBooking)}
                onEndReservation={() => endReservation(selectedBooking)}
                formatDate={formatDate}
                money={money}
                STATUS_LABEL={STATUS_LABEL}
                styles={styles}
              />
            ) : (
              <AdminBookings
                bookings={bookings}
                onOpenBooking={openBookingById}
                formatDate={formatDate}
                money={money}
                STATUS_LABEL={STATUS_LABEL}
                styles={styles}
              />
            )}
          </section>
        )}

        {/* ROOM MANAGEMENT PAGE */}
        {activeTab === "rooms" && (
          <section className={styles.content}>
            <AdminRooms
              rooms={rooms}
              summary={summary}
              roomTypes={roomTypes}
              busyId={busyId}
              adding={adding}
              newRoom={newRoom}
              setNewRoom={setNewRoom}
              onAddRoom={addRoom}
              onToggleActive={toggleActive}
              onRemoveRoom={(roomId) => {
                const room = rooms.find((item) => item.id === roomId);
                if (room) removeRoom(room);
              }}
              onRefreshRooms={loadRooms}
              onError={handleError}
              styles={styles}
            />
          </section>
        )}

        {/* ROOM TYPES & PRICING PAGE */}
        {activeTab === "pricing" && (
          <section className={styles.content}>
            <div className={styles.pricingHeader}>
              <div>
                <h2>Manage room prices</h2>
                <p>
                  Update the base price for each room category. Changes apply to
                  new bookings only.
                </p>
              </div>
            </div>

            <div className={styles.pricingGrid}>
              {roomTypes.map((roomType) => (
                <div className={styles.pricingCard} key={roomType.id}>
                  <div className={styles.pricingCardTop}>
                    <div>
                      <span className={styles.pricingLabel}>ROOM CATEGORY</span>
                      <h3>{roomType.name}</h3>
                    </div>

                    <span className={styles.occupancyBadge}>
                      Up to {roomType.maxOccupancy} guests
                    </span>
                  </div>

                  <div className={styles.priceDisplay}>
                    <span>Base price per night</span>
                    <strong>{money(roomType.basePrice)}</strong>
                  </div>

                  {editingPriceId === roomType.id ? (
                    <div className={styles.priceEditor}>
                      <label>New price (₹)</label>

                      <input
                        type="number"
                        min="1"
                        max="10000000"
                        value={newPrice}
                        onChange={(e) => setNewPrice(e.target.value)}
                        placeholder="Enter new price"
                      />

                      <div className={styles.priceActions}>
                        <button
                          type="button"
                          className={styles.priceCancel}
                          disabled={savingPrice}
                          onClick={() => {
                            setEditingPriceId(null);
                            setNewPrice("");
                          }}
                        >
                          Cancel
                        </button>

                        <button
                          type="button"
                          className={styles.priceSave}
                          disabled={savingPrice}
                          onClick={() => updateRoomPrice(roomType.id)}
                        >
                          {savingPrice ? "Saving..." : "Save price"}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className={styles.editPriceBtn}
                      onClick={() => {
                        setEditingPriceId(roomType.id);
                        setNewPrice(String(roomType.basePrice));
                        setError("");
                      }}
                    >
                      Edit price →
                    </button>
                  )}
                </div>
              ))}
            </div>

            {roomTypes.length === 0 && (
              <div className={styles.emptyState}>
                No active room types found.
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
};

export default AdminDashboard;
