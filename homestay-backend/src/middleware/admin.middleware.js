
import jwt from "jsonwebtoken";
import prisma from "../config/prisma.js";

const COOKIE_NAME = "adminToken";

// Read the admin token from the HTTP-only cookie.
// Bearer fallback temporarily preserves compatibility with the old frontend.
const getAdminToken = (req) => {
  const cookieHeader = req.headers.cookie || "";

  const adminCookie = cookieHeader
    .split(";")
    .map((cookie) => cookie.trim())
    .find((cookie) => cookie.startsWith(`${COOKIE_NAME}=`));

  if (adminCookie) {
    try {
      return decodeURIComponent(
        adminCookie.substring(COOKIE_NAME.length + 1)
      );
    } catch {
      return null;
    }
  }

  const authHeader = req.headers.authorization;

  if (authHeader?.startsWith("Bearer ")) {
    return authHeader.split(" ")[1];
  }

  return null;
};

const adminMiddleware = async (req, res, next) => {
  try {
    const token = getAdminToken(req);

    if (!token) {
      return res.status(401).json({
        success: false,
        message: "Admin authentication required",
      });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    if (decoded.role !== "admin" || !decoded.sub) {
      return res.status(403).json({
        success: false,
        message: "Admin access only",
      });
    }

    // Verify that this admin actually exists in PostgreSQL.
    const admin = await prisma.admin.findUnique({
      where: { id: decoded.sub },
      select: {
        id: true,
        email: true,
      },
    });

    if (!admin) {
      return res.status(401).json({
        success: false,
        message: "Admin account not found. Please login again.",
      });
    }

    req.admin = admin;
    req.isAdmin = true;

    next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      message:
        error.name === "TokenExpiredError"
          ? "Session expired. Please login again."
          : "Invalid admin token",
    });
  }
};

export default adminMiddleware;
