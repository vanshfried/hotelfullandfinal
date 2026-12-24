import { useCallback, useEffect, useState } from "react";
import { adminApi } from "../../services/api";

const emptyBlockForm = {
  startAt: "",
  endAt: "",
  guestName: "",
  guestPhone: "",
  notes: "",
};

const toIndiaIso = (value) => {
  if (!value) return "";

  // datetime-local format: YYYY-MM-DDTHH:mm
  return `${value.length === 16 ? `${value}:00` : value}+05:30`;
};

const getBlocksFromResponse = (response) => {
  if (Array.isArray(response)) return response;
  if (Array.isArray(response?.data)) return response.data;
  if (Array.isArray(response?.blocks)) return response.blocks;
  if (Array.isArray(response?.data?.blocks)) return response.data.blocks;
  return [];
};

const AdminRooms = ({
  rooms,
  summary,
  roomTypes,
  busyId,
  adding,
  newRoom,
  setNewRoom,
  onAddRoom,
  onToggleActive,
  onRemoveRoom,
  onRefreshRooms,
  onError,
  styles,
}) => {
  const [selectedRoom, setSelectedRoom] = useState(null);
  const [blocks, setBlocks] = useState([]);
  const [blocksLoading, setBlocksLoading] = useState(false);

  const [blockForm, setBlockForm] = useState(emptyBlockForm);
  const [savingBlock, setSavingBlock] = useState(false);
  const [cancellingBlockId, setCancellingBlockId] = useState(null);

  const [blockNotice, setBlockNotice] = useState("");
  const [blockError, setBlockError] = useState("");

  // --------------------------------------------------
  // ROOM BLOCKS
  // --------------------------------------------------

  const loadBlocks = useCallback(
    async (roomId, silent = false) => {
      if (!roomId) return;

      if (!silent) {
        setBlocksLoading(true);
      }

      try {
        const response = await adminApi.getRoomBlocks(roomId);
        setBlocks(getBlocksFromResponse(response));
      } catch (error) {
        setBlockError(error.message || "Unable to load room reservations.");

        onError?.(error);
      } finally {
        if (!silent) {
          setBlocksLoading(false);
        }
      }
    },
    [onError],
  );

  const openRoomBlocks = (room) => {
    setSelectedRoom(room);
    setBlocks([]);
    setBlockForm(emptyBlockForm);
    setBlockNotice("");
    setBlockError("");

    loadBlocks(room.id);
  };

  const closeRoomBlocks = () => {
    setSelectedRoom(null);
    setBlocks([]);
    setBlockForm(emptyBlockForm);
    setBlockNotice("");
    setBlockError("");
  };

  // Refresh reservation history periodically while modal is open.
  useEffect(() => {
    if (!selectedRoom) return undefined;

    const interval = setInterval(() => {
      loadBlocks(selectedRoom.id, true);
    }, 60000);

    return () => clearInterval(interval);
  }, [selectedRoom?.id, loadBlocks]);

  // --------------------------------------------------
  // BLOCK FORM
  // --------------------------------------------------

  const handleBlockFormChange = (event) => {
    const { name, value } = event.target;

    setBlockForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  const handleCreateBlock = async (event) => {
    event.preventDefault();

    if (!selectedRoom) return;

    if (
      !blockForm.startAt ||
      !blockForm.endAt ||
      !blockForm.guestName.trim() ||
      !blockForm.guestEmail.trim() ||
      !blockForm.guestPhone.trim()
    ) {
      setBlockError("Please complete all guest and booking details.");
      return;
    }

    if (blockForm.startAt >= blockForm.endAt) {
      setBlockError("Checkout must be later than check-in.");
      return;
    }

    setSavingBlock(true);
    setBlockError("");
    setBlockNotice("");

    try {
      await adminApi.createRoomBlock(selectedRoom.id, {
        startAt: toIndiaIso(blockForm.startAt),
        endAt: toIndiaIso(blockForm.endAt),
        guestName: blockForm.guestName.trim(),
        guestEmail: blockForm.guestEmail.trim(),
        guestPhone: blockForm.guestPhone.trim(),
        guestsCount: Number(blockForm.guestsCount),
      });

      setBlockForm(emptyBlockForm);
      setBlockNotice("Offline booking created successfully.");

      await loadBlocks(selectedRoom.id);
      await onRefreshRooms?.();
    } catch (error) {
      setBlockError(error.message || "Unable to create offline booking.");
      onError?.(error);
    } finally {
      setSavingBlock(false);
    }
  };

  // --------------------------------------------------
  // CANCEL ROOM BLOCK
  // --------------------------------------------------

  const handleCancelBlock = async (blockId) => {
    const confirmed = window.confirm(
      "Are you sure you want to cancel this room reservation?",
    );

    if (!confirmed) return;

    setCancellingBlockId(blockId);
    setBlockError("");
    setBlockNotice("");

    try {
      await adminApi.cancelRoomBlock(blockId);

      setBlockNotice("Room reservation cancelled.");

      await loadBlocks(selectedRoom.id);
      await onRefreshRooms?.();
    } catch (error) {
      setBlockError(error.message || "Unable to cancel room reservation.");

      onError?.(error);
    } finally {
      setCancellingBlockId(null);
    }
  };

  // --------------------------------------------------
  // HELPERS
  // --------------------------------------------------

  const getBlockStatus = (block) => {
    const now = Date.now();
    const start = new Date(block.startAt).getTime();
    const end = new Date(block.endAt).getTime();

    if (!block.isActive) return "Cancelled";
    if (end <= now) return "Expired";
    if (start <= now) return "Occupied";

    return "Upcoming";
  };

  const formatDateTime = (value) => {
    if (!value) return "—";

    return new Date(value).toLocaleString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Asia/Kolkata",
    });
  };

  // --------------------------------------------------
  // UI
  // --------------------------------------------------

  return (
    <section>
      {/* ROOM MANAGEMENT HEADER */}
      <div className={styles.sectionHeading}>
        <div>
          <h2>Room Management</h2>
          <p>Add rooms and manage their availability.</p>
        </div>

        <span>{rooms.length} rooms</span>
      </div>

      {/* ADD ROOM */}
      <form className={styles.addForm} onSubmit={onAddRoom}>
        <h3>Add a room</h3>

        <div className={styles.addRow}>
          <input
            type="text"
            placeholder="Room number"
            value={newRoom.roomNumber}
            onChange={(event) =>
              setNewRoom((previous) => ({
                ...previous,
                roomNumber: event.target.value,
              }))
            }
            required
          />

          <select
            value={newRoom.roomTypeId}
            onChange={(event) =>
              setNewRoom((previous) => ({
                ...previous,
                roomTypeId: event.target.value,
              }))
            }
            required
          >
            <option value="">Select room type</option>

            {roomTypes.map((type) => (
              <option key={type.id} value={type.id}>
                {type.name} (
                {`₹${Number(type.basePrice || 0).toLocaleString("en-IN")}`})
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

      {/* ROOM LIST */}
      <div className={styles.roomGrid}>
        {rooms.length === 0 ? (
          <div className={styles.empty}>
            <h3>No rooms found</h3>
            <p>Add your first room using the form above.</p>
          </div>
        ) : (
          rooms.map((room) => (
            <article className={styles.roomCard} key={room.id}>
              <div className={styles.bookingTop}>
                <div>
                  <h3>Room {room.roomNumber}</h3>
                  <p>{room.roomType?.name || "Room"}</p>
                </div>

                <span
                  className={`${styles.badge} ${styles[room.status] || ""}`}
                >
                  {room.status ||
                    (room.isActive ? "AVAILABLE" : "OUT_OF_SERVICE")}
                </span>
              </div>

              {/* CURRENT GUEST */}
              {room.currentGuest && (
                <div className={styles.guestInfo}>
                  <strong>{room.currentGuest.name}</strong>

                  <span>{room.currentGuest.phone}</span>

                  <span>
                    {formatDateTime(room.currentGuest.checkIn)}
                    {" → "}
                    {formatDateTime(room.currentGuest.checkOut)}
                  </span>
                </div>
              )}

              {/* UPCOMING BOOKINGS */}
              {room.upcomingBookings > 0 && (
                <p className={styles.muted}>
                  {room.upcomingBookings} upcoming booking(s)
                </p>
              )}

              {/* ROOM ACTIONS */}
              <div className={styles.roomActions}>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={() => openRoomBlocks(room)}
                >
                  Offline Reservations
                </button>

                <button
                  type="button"
                  className={styles.secondaryBtn}
                  disabled={busyId === room.id}
                  onClick={() => onToggleActive(room)}
                >
                  {busyId === room.id
                    ? "Processing..."
                    : room.isActive
                      ? "Set out of service"
                      : "Put back in service"}
                </button>

                <button
                  type="button"
                  className={styles.dangerBtn}
                  disabled={busyId === room.id}
                  onClick={() => onRemoveRoom(room.id)}
                >
                  Delete
                </button>
              </div>
            </article>
          ))
        )}
      </div>

      {/* OFFLINE RESERVATION MODAL */}
      {selectedRoom && (
        <div
          className={styles.modalOverlay}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeRoomBlocks();
            }
          }}
        >
          <div
            className={styles.modal}
            role="dialog"
            aria-modal="true"
            aria-labelledby="room-block-title"
          >
            <div className={styles.sectionHeading}>
              <div>
                <h2 id="room-block-title">Room Bookings</h2>

                <p>
                  Room {selectedRoom.roomNumber} · {selectedRoom.roomType?.name}
                </p>
              </div>

              <button
                type="button"
                className={styles.secondaryBtn}
                onClick={closeRoomBlocks}
              >
                Close
              </button>
            </div>

            {blockNotice && <p className={styles.notice}>{blockNotice}</p>}

            {blockError && <p className={styles.error}>{blockError}</p>}

            {/* CREATE OFFLINE RESERVATION */}
            <form className={styles.blockForm} onSubmit={handleCreateBlock}>
              <h3>Create Offline Booking</h3>

              <label>
                Guest name
                <input
                  type="text"
                  name="guestName"
                  placeholder="Guest name"
                  maxLength={100}
                  value={blockForm.guestName}
                  onChange={handleBlockFormChange}
                  required
                />
              </label>

              <label>
                Guest email
                <input
                  type="email"
                  name="guestEmail"
                  placeholder="Guest email"
                  value={blockForm.guestEmail}
                  onChange={handleBlockFormChange}
                  required
                />
              </label>

              <label>
                Guest phone
                <input
                  type="tel"
                  name="guestPhone"
                  placeholder="Guest phone"
                  maxLength={30}
                  value={blockForm.guestPhone}
                  onChange={handleBlockFormChange}
                  required
                />
              </label>

              <label>
                Number of guests
                <input
                  type="number"
                  name="guestsCount"
                  min="1"
                  max={selectedRoom.roomType?.maxOccupancy || 100}
                  value={blockForm.guestsCount}
                  onChange={handleBlockFormChange}
                  required
                />
              </label>

              <label>
                Check-in date and time
                <input
                  type="datetime-local"
                  name="startAt"
                  value={blockForm.startAt}
                  onChange={handleBlockFormChange}
                  required
                />
              </label>

              <label>
                Checkout date and time
                <input
                  type="datetime-local"
                  name="endAt"
                  value={blockForm.endAt}
                  onChange={handleBlockFormChange}
                  min={blockForm.startAt || undefined}
                  required
                />
              </label>

              <button type="submit" disabled={savingBlock}>
                {savingBlock ? "Creating booking..." : "Create Booking"}
              </button>
            </form>

            {/* RESERVATION HISTORY */}
            <div className={styles.blockList}>
              <h3>Booking History</h3>

              {blocksLoading ? (
                <p>Loading reservations...</p>
              ) : blocks.length === 0 ? (
                <p>No offline reservations for this room.</p>
              ) : (
                blocks.map((block) => {
                  const status = getBlockStatus(block);

                  return (
                    <div className={styles.blockCard} key={block.id}>
                      <div>
                        <strong>{block.guestName || "Offline guest"}</strong>

                        <p>{block.guestPhone || "No phone provided"}</p>

                        {block.guestEmail && <p>{block.guestEmail}</p>}

                        {block.bookingCode && (
                          <p>Booking: {block.bookingCode}</p>
                        )}

                        {block.guestsCount && (
                          <p>Guests: {block.guestsCount}</p>
                        )}

                        <p>
                          {formatDateTime(block.startAt)}
                          {" — "}
                          {formatDateTime(block.endAt)}
                        </p>

                        <span
                          className={`${styles.badge} ${
                            block.status === "CHECKED_IN"
                              ? styles.OCCUPIED
                              : block.status === "CANCELLED" ||
                                  block.status === "CHECKED_OUT" ||
                                  block.status === "NO_SHOW"
                                ? styles.OUT_OF_SERVICE
                                : styles.CONFIRMED
                          }`}
                        >
                          {block.status || getBlockStatus(block)}
                        </span>
                      </div>

                      {block.isBooking ? (
                        block.status === "CONFIRMED"
                      ) : block.isActive &&
                        new Date(block.endAt).getTime() > Date.now() ? (
                        <button
                          type="button"
                          className={styles.dangerBtn}
                          disabled={cancellingBlockId === block.id}
                          onClick={() => handleCancelBlock(block.id)}
                        >
                          {cancellingBlockId === block.id
                            ? "Cancelling..."
                            : "Cancel"}
                        </button>
                      ) : null}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

export default AdminRooms;
