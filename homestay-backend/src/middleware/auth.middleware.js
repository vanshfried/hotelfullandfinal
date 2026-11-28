import jwt from "jsonwebtoken";

const CUSTOMER_COOKIE_NAME = "customerToken";

const getCustomerToken = (req) => {
  // 1. Prefer the HTTP-only customer cookie.
  const cookieHeader = req.headers.cookie || "";

  const customerCookie = cookieHeader
    .split(";")
    .map((cookie) => cookie.trim())
    .find((cookie) => cookie.startsWith(`${CUSTOMER_COOKIE_NAME}=`));

  if (customerCookie) {
    try {
      return decodeURIComponent(
        customerCookie.substring(CUSTOMER_COOKIE_NAME.length + 1),
      );
    } catch {
      return null;
    }
  }

  // 2. Temporary compatibility with existing Bearer-token clients.
  const authHeader = req.headers.authorization;

  if (authHeader?.startsWith("Bearer ")) {
    return authHeader.split(" ")[1];
  }

  return null;
};

const authMiddleware = (req, res, next) => {
  try {
    const token = getCustomerToken(req);

    if (!token) {
      return res.status(401).json({
        success: false,
        message: "Authentication required. Please login.",
      });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET, {
      algorithms: ["HS256"],
    });

    if (!decoded.sub || decoded.role === "admin") {
      return res.status(401).json({
        success: false,
        message: "Invalid customer authentication token",
      });
    }

    req.customerId = decoded.sub;

    next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      message:
        error.name === "TokenExpiredError"
          ? "Session expired. Please login again."
          : "Invalid authentication token",
    });
  }
};

export default authMiddleware;
