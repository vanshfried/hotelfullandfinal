import express from "express";

import {
  createPaymentOrder,
  verifyPayment,
} from "../controllers/payment.controller.js";

import {
  createBillingTest,
} from "../controllers/testcontroller.js";

import {
  createBillingPaymentLink,
} from "../controllers/paymentLink.controller.js";

import authMiddleware from "../middleware/auth.middleware.js";
const router = express.Router();

// Existing booking payment
router.post("/create-order", authMiddleware, createPaymentOrder);
// Verify Razorpay payment
router.post("/verify", authMiddleware, verifyPayment);

// Billing calculation test
router.post("/billing-test", createBillingTest);

// Actual hosted payment page
router.post("/create-payment-link", authMiddleware, createBillingPaymentLink);

export default router;