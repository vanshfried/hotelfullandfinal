import express from "express";
import { handleRazorpayWebhook } from "../controllers/webhook.controller.js";

const router = express.Router();

// Razorpay signature verification requires the raw request body.
router.post(
  "/razorpay",
  express.raw({ type: "application/json" }),
  handleRazorpayWebhook,
);

export default router;