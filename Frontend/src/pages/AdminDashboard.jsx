
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import styles from "./styles/Admin.module.css";
import { adminApi } from "../services/api";

const STATUS_LABEL = {
  AVAILABLE: "Available",
  OCCUPIED: "Occupied",
  HELD: "Payment pending",
  OUT_OF_SERVICE: "Out of service",
};

const formatDate = (d) =>
  new Date(d).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });

const AdminDashboard = () => {
  const navigate = useNavigate();

  const [rooms, setRooms] = useState([]);
  const [summary, setSummary] = useState(null);
  const [roomTypes, setRoomTypes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [newRoom, setNewRoom] = useState({
    roomNumber: "",
    roomTypeId: "",
  });
  const [adding, setAdding] = useState(false);

  // Clear the server-side cookie and return to admin login.
  const logout = useCallback(async () => {
    try {
      await adminApi.logout();
    } catch (err) {
      console.error("Admin logout request failed:", err);
    } finally {
      // Remove any legacy token left by the old authentication system.
      localStorage.removeItem("gsx_admin_token");

      navigate("/admin/login", { replace: true });
    }
  }, [navigate]);

  // Handle expired or invalid admin sessions.
  const handleError = useCallback(
    (err) => {
      if (err.status === 401 || err.status === 403) {
        logout();
        return;
      }

      setError(err.message || "Something went wrong.");
    },
    [logout]
  );

  const loadRooms = useCallback(async () => {
    try {
      const response = await adminApi.getRooms();

      setRooms(response.data || []);
      setSummary(response.summary || null);
      setError("");
    } catch (err) {
      handleError(err);
    }
  }, [handleError]);

  // Load rooms and room types when the dashboard opens.
  useEffect(() => {
    let cancelled = false;

    const init = async () => {
      try {
        const [roomsResponse, typesResponse] = await Promise.all([
          adminApi.getRooms(),
          adminApi.getRoomTypes(),
        ]);

        if (cancelled) return;

        setRooms(roomsResponse.data || []);
        setSummary(roomsResponse.summary || null);

        const types = typesResponse.data || [];
        setRoomTypes(types);

        setNewRoom((prev) => ({
          ...prev,
          roomTypeId: types[0]?.id || "",
        }));
      } catch (err) {
        if (!cancelled) {
          handleError(err);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    init();

    return () => {
      cancelled = true;
    };
  }, [handleError]);

  const toggleActive = async (room) => {
    if (
      room.isActive &&
      room.upcomingBookings > 0 &&
      !window.confirm(
        `Room ${room.roomNumber} has ${room.upcomingBookings} upcoming booking(s). ` +
          `Disabling it only hides it from NEW bookings — existing ones stay. Continue?`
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
    if (
      !window.confirm(
        `Delete room ${room.roomNumber}? This cannot be undone.`
      )
    ) {
      return;
    }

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
    } catch (err) {
      handleError(err);
    } finally {
      setAdding(false);
    }
  };

  if (loading) {
    return <div className={styles.center}>Loading rooms...</div>;
  }

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1>Room Management</h1>

        <div className={styles.headerActions}>
          <button className={styles.ghostBtn} onClick={loadRooms}>
            Refresh
          </button>

          <button className={styles.ghostBtn} onClick={logout}>
            Logout
          </button>
        </div>
      </header>

      {error && <div className={styles.error}>{error}</div>}

      {summary && (
        <div className={styles.summary}>
          <div>
            <strong>{summary.total}</strong>
            <span>Total</span>
          </div>

          <div>
            <strong>{summary.available}</strong>
            <span>Available</span>
          </div>

          <div>
            <strong>{summary.occupied}</strong>
            <span>Occupied</span>
          </div>

          <div>
            <strong>{summary.held}</strong>
            <span>Pending</span>
          </div>

          <div>
            <strong>{summary.outOfService}</strong>
            <span>Out of service</span>
          </div>
        </div>
      )}

      <form className={styles.addForm} onSubmit={addRoom}>
        <h2>Add a room</h2>

        <div className={styles.addRow}>
          <input
            placeholder="Room number (e.g. 108)"
            value={newRoom.roomNumber}
            onChange={(e) =>
              setNewRoom({
                ...newRoom,
                roomNumber: e.target.value,
              })
            }
            required
          />

          <select
            value={newRoom.roomTypeId}
            onChange={(e) =>
              setNewRoom({
                ...newRoom,
                roomTypeId: e.target.value,
              })
            }
            required
          >
            {roomTypes.map((type) => (
              <option key={type.id} value={type.id}>
                {type.name} (₹{Number(type.basePrice)})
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

      <div className={styles.grid}>
        {rooms.map((room) => (
          <div key={room.id} className={styles.card}>
            <div className={styles.cardTop}>
              <div>
                <h3>Room {room.roomNumber}</h3>
                <p>{room.roomType.name}</p>
              </div>

              <span
                className={`${styles.badge} ${styles[room.status]}`}
              >
                {STATUS_LABEL[room.status]}
              </span>
            </div>

            {room.currentGuest && (
              <div className={styles.guest}>
                <strong>{room.currentGuest.name}</strong>
                <span>{room.currentGuest.phone}</span>

                <span>
                  {formatDate(room.currentGuest.checkIn)} →{" "}
                  {formatDate(room.currentGuest.checkOut)} ·{" "}
                  {room.currentGuest.bookingCode}
                </span>
              </div>
            )}

            {room.upcomingBookings > 0 && (
              <p className={styles.upcoming}>
                {room.upcomingBookings} upcoming booking(s)
              </p>
            )}

            <div className={styles.cardActions}>
              <button
                className={styles.ghostBtn}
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
          </div>
        ))}
      </div>
    </div>
  );
};

export default AdminDashboard;
