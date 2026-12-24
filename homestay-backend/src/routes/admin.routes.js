import express from "express";
import adminMiddleware from "../middleware/admin.middleware.js";

import {
  adminLogin,
  adminLogout,
  adminMe,
  getAdminRooms,
  getAdminRoomTypes,
  createRoom,
  updateRoom,
  deleteRoom,
  getAdminBookings,
  getAdminBookingById,
  adminCheckInBooking,
  adminEndReservation,
  updateRoomTypePrice,

  // Offline room booking / blocking
  getRoomBlocks,
  createRoomBlock,
  cancelRoomBlock,
} from "../controllers/admin.controller.js";

const router = express.Router();

// Public authentication routes
router.post("/login", adminLogin);
router.post("/logout", adminLogout);

// Protected routes
router.use(adminMiddleware);

router.get("/me", adminMe);

// Room management
router.get("/rooms", getAdminRooms);
router.get("/room-types", getAdminRoomTypes);
router.patch("/room-types/:id/price", updateRoomTypePrice);
router.post("/rooms", createRoom);
router.patch("/rooms/:id", updateRoom);
router.delete("/rooms/:id", deleteRoom);

// Offline room booking / blocking
router.get("/rooms/:id/blocks", getRoomBlocks);
router.post("/rooms/:id/blocks", createRoomBlock);
router.patch("/blocks/:id/cancel", cancelRoomBlock);

// Booking management
router.get("/bookings", getAdminBookings);
router.get("/bookings/:id", getAdminBookingById);
router.patch("/bookings/:id/check-in", adminCheckInBooking);
router.patch("/bookings/:id/end-reservation", adminEndReservation);

export default router;
