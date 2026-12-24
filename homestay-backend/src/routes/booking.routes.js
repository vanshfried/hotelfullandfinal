
import express from "express";

import {
  createBooking,
  getMyBookings,
  getBookingHistory,
} from "../controllers/booking.controller.js";

import {
  cancelBookingAndRefund,
  getMyRefundHistory
} from "../controllers/refund.controller.js";

import authMiddleware from "../middleware/auth.middleware.js";

const router = express.Router();

// All booking endpoints require customer authentication.
router.use(authMiddleware);

router.post("/", createBooking);

router.get("/my-bookings", getMyBookings);

router.get("/history", getBookingHistory);

// Customer cancellation and refund request.
router.post("/:id/cancel", cancelBookingAndRefund);
router.get("/refund-history", getMyRefundHistory);
export default router;
