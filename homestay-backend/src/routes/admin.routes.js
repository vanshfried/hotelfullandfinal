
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
router.post("/rooms", createRoom);
router.patch("/rooms/:id", updateRoom);
router.delete("/rooms/:id", deleteRoom);

export default router;
