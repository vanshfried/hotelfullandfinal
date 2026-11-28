import express from "express";
import { createBooking } from "../controllers/booking.controller.js";
import authMiddleware from "../middleware/auth.middleware.js";

const router = express.Router();

// Only authenticated customers can create bookings.
router.post("/", authMiddleware, createBooking);

export default router;