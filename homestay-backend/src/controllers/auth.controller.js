
import prisma from "../config/prisma.js";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";

// =====================================================
// CONFIGURATION
// =====================================================

const CUSTOMER_COOKIE_NAME = "customerToken";
const SESSION_DURATION_MS = 30 * 24 * 60 * 60 * 1000;
const SESSION_DURATION = "30d";

// =====================================================
// COOKIE HELPERS
// =====================================================

const getCookieOptions = () => {
  const sameSite = process.env.CUSTOMER_COOKIE_SAME_SITE || "lax";

  if (!["strict", "lax", "none"].includes(sameSite)) {
    throw new Error("Invalid CUSTOMER_COOKIE_SAME_SITE configuration");
  }

  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production" || sameSite === "none",
    sameSite,
    path: "/",
  };
};

const setCustomerCookie = (res, token) => {
  res.cookie(CUSTOMER_COOKIE_NAME, token, {
    ...getCookieOptions(),
    maxAge: SESSION_DURATION_MS,
  });
};

const clearCustomerCookie = (res) => {
  res.clearCookie(CUSTOMER_COOKIE_NAME, getCookieOptions());
};

// =====================================================
// VALIDATION
// =====================================================

const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),

  email: z.string()
    .trim()
    .email()
    .transform((value) => value.toLowerCase()),

  phone: z.string()
    .trim()
    .regex(/^[6-9]\d{9}$/, "Invalid Indian mobile number"),

  password: z.string().min(8).max(72),
});

const loginSchema = z.object({
  identifier: z.string().trim().min(1),
  password: z.string().min(1),
});

// =====================================================
// JWT GENERATION
// =====================================================

const generateToken = (customerId) => {
  if (!process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET is missing");
  }

  return jwt.sign(
    {
      sub: customerId,
      role: "customer",
    },
    process.env.JWT_SECRET,
    {
      expiresIn: SESSION_DURATION,
      algorithm: "HS256",
    }
  );
};

// =====================================================
// CUSTOMER RESPONSE
// =====================================================

const customerSelect = {
  id: true,
  name: true,
  email: true,
  phone: true,
  createdAt: true,
};

// =====================================================
// REGISTER CUSTOMER
// =====================================================

// POST /api/auth/register

export const registerCustomer = async (req, res) => {
  try {
    const validation = registerSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid registration details",
        errors: validation.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      });
    }

    const { name, email, phone, password } = validation.data;

    // Check existing email or phone.
    const existingCustomer = await prisma.customer.findFirst({
      where: {
        OR: [
          { email },
          { phone },
        ],
      },
    });

    if (existingCustomer) {
      return res.status(409).json({
        success: false,
        message:
          existingCustomer.email === email
            ? "Email is already registered"
            : "Mobile number is already registered",
      });
    }

    // Hash password.
    const passwordHash = await bcrypt.hash(password, 12);

    // Create customer.
    const customer = await prisma.customer.create({
      data: {
        name,
        email,
        phone,
        passwordHash,
      },
      select: customerSelect,
    });

    // Automatically authenticate after registration.
    const token = generateToken(customer.id);

    setCustomerCookie(res, token);

    return res.status(201).json({
      success: true,
      message: "Account created successfully",
      customer,
      session: {
        expiresIn: SESSION_DURATION,
      },
    });

  } catch (error) {
    console.error("Registration error:", error);

    if (error.code === "P2002") {
      return res.status(409).json({
        success: false,
        message: "Email or mobile number already registered",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Something went wrong during registration",
    });
  }
};

// =====================================================
// LOGIN CUSTOMER
// =====================================================

// POST /api/auth/login

export const loginCustomer = async (req, res) => {
  try {
    const validation = loginSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Please provide valid login details",
      });
    }

    const { identifier, password } = validation.data;

    const normalizedIdentifier = identifier.toLowerCase();

    const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
      normalizedIdentifier
    );

    const isPhone = /^[6-9]\d{9}$/.test(identifier);

    if (!isEmail && !isPhone) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid email or 10-digit Indian mobile number",
      });
    }

    // Find customer using email OR phone.
    const customer = await prisma.customer.findFirst({
      where: isEmail
        ? { email: normalizedIdentifier }
        : { phone: identifier },
    });

    if (!customer || !customer.isActive) {
      return res.status(401).json({
        success: false,
        message: "Invalid email/mobile number or password",
      });
    }

    // Verify password.
    const passwordMatches = await bcrypt.compare(
      password,
      customer.passwordHash
    );

    if (!passwordMatches) {
      return res.status(401).json({
        success: false,
        message: "Invalid email/mobile number or password",
      });
    }

    // Generate 30-day customer session.
    const token = generateToken(customer.id);

    setCustomerCookie(res, token);

    return res.status(200).json({
      success: true,
      message: "Login successful",
      customer: {
        id: customer.id,
        name: customer.name,
        email: customer.email,
        phone: customer.phone,
      },
      session: {
        expiresIn: SESSION_DURATION,
      },
    });

  } catch (error) {
    console.error("Login error:", error);

    return res.status(500).json({
      success: false,
      message: "Something went wrong during login",
    });
  }
};

// =====================================================
// GET LOGGED-IN CUSTOMER
// =====================================================

// GET /api/auth/me

export const getMe = async (req, res) => {
  try {
    const customer = await prisma.customer.findUnique({
      where: {
        id: req.customerId,
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        isActive: true,
        createdAt: true,
      },
    });

    if (!customer || !customer.isActive) {
      clearCustomerCookie(res);

      return res.status(401).json({
        success: false,
        message: "Customer account not found or inactive",
      });
    }

    return res.status(200).json({
      success: true,
      customer,
    });

  } catch (error) {
    console.error("Get customer error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch customer details",
    });
  }
};

// =====================================================
// LOGOUT CUSTOMER
// =====================================================

// POST /api/auth/logout

export const logoutCustomer = async (req, res) => {
  try {
    clearCustomerCookie(res);

    return res.status(200).json({
      success: true,
      message: "Logged out successfully",
    });
  } catch (error) {
    console.error("Customer logout error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to logout",
    });
  }
};
