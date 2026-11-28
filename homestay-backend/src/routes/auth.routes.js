
import express from "express";

import {
  registerCustomer,
  loginCustomer,
  getMe,
  logoutCustomer,
} from "../controllers/auth.controller.js";

import authMiddleware from "../middleware/auth.middleware.js";

const router = express.Router();

// Public routes
router.post("/register", registerCustomer);
router.post("/login", loginCustomer);

// Protected routes
router.get("/me", authMiddleware, getMe);

// Logout
router.post("/logout", logoutCustomer);

export default router;
