import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { z } from "zod";
import prisma from "../config/prisma.js";
import { releaseExpiredHolds } from "../utils/booking.utils.js";

// =====================================================
// CONFIGURATION
// =====================================================

const ADMIN_COOKIE_NAME = "adminToken";
const SESSION_DURATION_MS = 30 * 24 * 60 * 60 * 1000;
const SESSION_DURATION = "30d";

// =====================================================
// HELPERS
// =====================================================

const getCookieOptions = () => {
  const sameSite = process.env.ADMIN_COOKIE_SAME_SITE || "lax";

  if (!["strict", "lax", "none"].includes(sameSite)) {
    throw new Error("Invalid ADMIN_COOKIE_SAME_SITE configuration");
  }

  return {
    httpOnly: true,
    secure: true,
    sameSite: "none",
    path: "/",
  };
};

const setAdminCookie = (res, token) => {
  res.cookie(ADMIN_COOKIE_NAME, token, {
    ...getCookieOptions(),
    maxAge: SESSION_DURATION_MS,
  });
};

const clearAdminCookie = (res) => {
  res.clearCookie(ADMIN_COOKIE_NAME, getCookieOptions());
};

const getTodayDate = () => {
  const ymd = new Date().toLocaleDateString("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });

  return new Date(`${ymd}T00:00:00.000Z`);
};

const sendError = (res, status, message) => {
  return res.status(status).json({
    success: false,
    message,
  });
};

// =====================================================
// VALIDATION SCHEMAS
// =====================================================

const loginSchema = z.object({
  email: z.email().trim().toLowerCase(),
  password: z.string().min(1),
});

const createRoomSchema = z.object({
  roomNumber: z.string().trim().min(1).max(20),
  roomTypeId: z.string().trim().min(1),
});

const updateRoomSchema = z
  .object({
    isActive: z.boolean().optional(),
    roomNumber: z.string().trim().min(1).max(20).optional(),
    roomTypeId: z.string().trim().min(1).optional(),
  })
  .refine((data) => Object.keys(data).length > 0);

// =====================================================
// ADMIN AUTHENTICATION
// =====================================================

// POST /api/admin/login
export const adminLogin = async (req, res) => {
  try {
    const validation = loginSchema.safeParse(req.body);

    if (!validation.success) {
      return sendError(res, 400, "Enter a valid email and password");
    }

    if (!process.env.JWT_SECRET) {
      console.error("JWT_SECRET is missing");
      return sendError(res, 500, "Authentication is not configured");
    }

    const { email, password } = validation.data;

    // Fetch the single admin account from PostgreSQL.
    const admin = await prisma.admin.findUnique({
      where: { email },
      select: {
        id: true,
        email: true,
        passwordHash: true,
      },
    });

    if (!admin) {
      return sendError(res, 401, "Invalid admin email or password");
    }

    const validPassword = await bcrypt.compare(password, admin.passwordHash);

    if (!validPassword) {
      return sendError(res, 401, "Invalid admin email or password");
    }

    // Include the database ID to identify the authenticated admin.
    const token = jwt.sign(
      {
        sub: admin.id,
        role: "admin",
      },
      process.env.JWT_SECRET,
      {
        expiresIn: SESSION_DURATION,
        algorithm: "HS256",
      },
    );

    setAdminCookie(res, token);

    return res.status(200).json({
      success: true,
      message: "Admin login successful",
      admin: {
        id: admin.id,
        email: admin.email,
      },
      session: {
        expiresIn: SESSION_DURATION,
      },
    });
  } catch (error) {
    console.error("Admin login error:", error);
    return sendError(res, 500, "Failed to login");
  }
};

// GET /api/admin/me
export const adminMe = async (req, res) => {
  try {
    return res.status(200).json({
      success: true,
      admin: req.admin,
    });
  } catch (error) {
    console.error("Admin me error:", error);
    return sendError(res, 500, "Failed to fetch admin profile");
  }
};

// POST /api/admin/logout
export const adminLogout = async (req, res) => {
  try {
    clearAdminCookie(res);

    return res.status(200).json({
      success: true,
      message: "Admin logged out successfully",
    });
  } catch (error) {
    console.error("Admin logout error:", error);
    return sendError(res, 500, "Failed to logout");
  }
};

// =====================================================
// ADMIN BOOKING MANAGEMENT
// =====================================================

const adminBookingInclude = {
  bookingRooms: {
    include: {
      room: {
        select: {
          id: true,
          roomNumber: true,
          roomType: {
            select: {
              name: true,
            },
          },
        },
      },
    },
  },
  payments: {
    select: {
      id: true,
      purpose: true,
      method: true,
      amount: true,
      status: true,
      capturedAt: true,
    },
    orderBy: {
      createdAt: "asc",
    },
  },
  addOns: {
    select: {
      name: true,
      quantity: true,
      totalPrice: true,
    },
  },
};

// GET /api/admin/bookings
// Shows confirmed and checked-in bookings.
export const getAdminBookings = async (req, res) => {
  try {
    const bookings = await prisma.booking.findMany({
      where: {
        status: {
          in: ["CONFIRMED", "CHECKED_IN"],
        },
      },
      include: adminBookingInclude,
      orderBy: [{ checkIn: "asc" }, { createdAt: "desc" }],
    });

    return res.status(200).json({
      success: true,
      count: bookings.length,
      data: bookings,
    });
  } catch (error) {
    console.error("Admin get bookings error:", error);
    return sendError(res, 500, "Failed to load bookings");
  }
};

// GET /api/admin/bookings/:id
// Shows complete details of one booking.
export const getAdminBookingById = async (req, res) => {
  try {
    const booking = await prisma.booking.findUnique({
      where: {
        id: req.params.id,
      },
      include: adminBookingInclude,
    });

    if (!booking) {
      return sendError(res, 404, "Booking not found");
    }

    return res.status(200).json({
      success: true,
      data: booking,
    });
  } catch (error) {
    console.error("Admin get booking details error:", error);
    return sendError(res, 500, "Failed to load booking details");
  }
};

// PATCH /api/admin/bookings/:id/check-in
export const adminCheckInBooking = async (req, res) => {
  try {
    const result = await prisma.$transaction(async (tx) => {
      const booking = await tx.booking.findUnique({
        where: {
          id: req.params.id,
        },
        include: {
          bookingRooms: {
            select: {
              reservationStatus: true,
            },
          },
        },
      });

      if (!booking) {
        return { error: "NOT_FOUND" };
      }

      if (booking.status !== "CONFIRMED") {
        return { error: "INVALID_STATUS" };
      }

      if (
        booking.bookingRooms.length === 0 ||
        booking.bookingRooms.some(
          (room) => room.reservationStatus !== "CONFIRMED",
        )
      ) {
        return { error: "ROOMS_NOT_RESERVED" };
      }

      // Guard against duplicate or concurrent check-in actions.
      const updated = await tx.booking.updateMany({
        where: {
          id: booking.id,
          status: "CONFIRMED",
        },
        data: {
          status: "CHECKED_IN",
          checkedInAt: new Date(),
        },
      });

      if (updated.count !== 1) {
        return { error: "INVALID_STATUS" };
      }

      return {
        booking: await tx.booking.findUnique({
          where: { id: booking.id },
          include: adminBookingInclude,
        }),
      };
    });

    if (result.error === "NOT_FOUND") {
      return sendError(res, 404, "Booking not found");
    }

    if (result.error === "INVALID_STATUS") {
      return sendError(res, 409, "Only confirmed bookings can be checked in");
    }

    if (result.error === "ROOMS_NOT_RESERVED") {
      return sendError(
        res,
        409,
        "All rooms must have active reservations before check-in",
      );
    }

    return res.status(200).json({
      success: true,
      message: "Guest checked in successfully",
      data: result.booking,
    });
  } catch (error) {
    console.error("Admin check-in error:", error);
    return sendError(res, 500, "Failed to check in booking");
  }
};

// PATCH /api/admin/bookings/:id/end-reservation
// Ends the entire booking and releases all its rooms.
export const adminEndReservation = async (req, res) => {
  try {
    const result = await prisma.$transaction(async (tx) => {
      const booking = await tx.booking.findUnique({
        where: {
          id: req.params.id,
        },
        select: {
          id: true,
          status: true,
          checkedInAt: true,
        },
      });

      if (!booking) {
        return { error: "NOT_FOUND" };
      }

      if (!["CONFIRMED", "CHECKED_IN"].includes(booking.status)) {
        return { error: "INVALID_STATUS" };
      }

      // A booking ended before check-in is recorded as NO_SHOW.
      // A booking ended after check-in is recorded as CHECKED_OUT.
      const finalStatus =
        booking.status === "CHECKED_IN" ? "CHECKED_OUT" : "NO_SHOW";

      const updated = await tx.booking.updateMany({
        where: {
          id: booking.id,
          status: booking.status,
        },
        data: {
          status: finalStatus,
          checkedOutAt: new Date(),
        },
      });

      if (updated.count !== 1) {
        return { error: "INVALID_STATUS" };
      }

      // Release every room belonging to this booking.
      await tx.bookingRoom.updateMany({
        where: {
          bookingId: booking.id,
          reservationStatus: {
            in: ["HELD", "CONFIRMED"],
          },
        },
        data: {
          reservationStatus: "RELEASED",
        },
      });

      return {
        booking: await tx.booking.findUnique({
          where: { id: booking.id },
          include: adminBookingInclude,
        }),
      };
    });

    if (result.error === "NOT_FOUND") {
      return sendError(res, 404, "Booking not found");
    }

    if (result.error === "INVALID_STATUS") {
      return sendError(
        res,
        409,
        "This booking has already ended or cannot be ended",
      );
    }

    return res.status(200).json({
      success: true,
      message: "Reservation ended and all assigned rooms released",
      data: result.booking,
    });
  } catch (error) {
    console.error("Admin end reservation error:", error);
    return sendError(res, 500, "Failed to end reservation");
  }
};

// =====================================================
// ROOM MANAGEMENT
// =====================================================

// GET /api/admin/rooms
// Room status:
// OUT_OF_SERVICE - Room disabled by admin
// OCCUPIED       - Confirmed booking covers today
// HELD           - Active payment hold covers today
// AVAILABLE      - Room is free today

export const getAdminRooms = async (req, res) => {
  try {
    const today = getTodayDate();

    const rooms = await prisma.$transaction(async (tx) => {
      await releaseExpiredHolds(tx);

      return tx.room.findMany({
        include: {
          roomType: {
            select: {
              id: true,
              name: true,
              basePrice: true,
              maxOccupancy: true,
            },
          },
          bookingRooms: {
            where: {
              reservationStatus: {
                in: ["HELD", "CONFIRMED"],
              },
              checkOut: {
                gt: today,
              },
            },
            include: {
              booking: {
                select: {
                  bookingCode: true,
                  guestName: true,
                  guestPhone: true,
                },
              },
            },
            orderBy: {
              checkIn: "asc",
            },
          },
        },
        orderBy: {
          roomNumber: "asc",
        },
      });
    });

    const data = rooms.map((room) => {
      const currentBookings = room.bookingRooms.filter(
        (booking) => booking.checkIn <= today && booking.checkOut > today,
      );

      // Prefer confirmed bookings over payment holds.
      const current =
        currentBookings.find(
          (booking) => booking.reservationStatus === "CONFIRMED",
        ) ||
        currentBookings.find((booking) => booking.reservationStatus === "HELD");

      let status = "AVAILABLE";

      if (!room.isActive) {
        status = "OUT_OF_SERVICE";
      } else if (current?.reservationStatus === "CONFIRMED") {
        status = "OCCUPIED";
      } else if (current?.reservationStatus === "HELD") {
        status = "HELD";
      }

      const upcoming = room.bookingRooms.filter(
        (booking) => booking.checkIn > today,
      );

      return {
        id: room.id,
        roomNumber: room.roomNumber,
        isActive: room.isActive,
        status,
        roomType: room.roomType,

        currentGuest: current
          ? {
              name: current.booking.guestName,
              phone: current.booking.guestPhone,
              bookingCode: current.booking.bookingCode,
              checkIn: current.checkIn,
              checkOut: current.checkOut,
            }
          : null,

        upcomingBookings: upcoming.length,
      };
    });

    const summary = {
      total: data.length,
      available: 0,
      occupied: 0,
      held: 0,
      outOfService: 0,
    };

    for (const room of data) {
      switch (room.status) {
        case "AVAILABLE":
          summary.available++;
          break;
        case "OCCUPIED":
          summary.occupied++;
          break;
        case "HELD":
          summary.held++;
          break;
        case "OUT_OF_SERVICE":
          summary.outOfService++;
          break;
      }
    }

    return res.status(200).json({
      success: true,
      summary,
      data,
    });
  } catch (error) {
    console.error("Admin get rooms error:", error);
    return sendError(res, 500, "Failed to load rooms");
  }
};

// =====================================================
// ROOM TYPES
// =====================================================

// GET /api/admin/room-types
export const getAdminRoomTypes = async (req, res) => {
  try {
    const roomTypes = await prisma.roomType.findMany({
      where: {
        isActive: true,
      },
      select: {
        id: true,
        name: true,
        basePrice: true,
        maxOccupancy: true,
      },
      orderBy: {
        basePrice: "asc",
      },
    });

    return res.status(200).json({
      success: true,
      data: roomTypes,
    });
  } catch (error) {
    console.error("Admin get room types error:", error);
    return sendError(res, 500, "Failed to load room types");
  }
};

// =====================================================
// CREATE ROOM
// =====================================================

// POST /api/admin/rooms
export const createRoom = async (req, res) => {
  try {
    const validation = createRoomSchema.safeParse(req.body);

    if (!validation.success) {
      return sendError(
        res,
        400,
        "Valid room number and room type are required",
      );
    }

    const { roomNumber, roomTypeId } = validation.data;

    const roomType = await prisma.roomType.findUnique({
      where: {
        id: roomTypeId,
      },
      select: {
        id: true,
        isActive: true,
      },
    });

    if (!roomType) {
      return sendError(res, 404, "Room type not found");
    }

    if (!roomType.isActive) {
      return sendError(res, 400, "Cannot add a room to an inactive room type");
    }

    const room = await prisma.room.create({
      data: {
        roomNumber,
        roomTypeId,
      },
      include: {
        roomType: {
          select: {
            id: true,
            name: true,
            basePrice: true,
            maxOccupancy: true,
          },
        },
      },
    });

    return res.status(201).json({
      success: true,
      message: "Room created successfully",
      data: room,
    });
  } catch (error) {
    if (error.code === "P2002") {
      return sendError(res, 409, "A room with this number already exists");
    }

    if (error.code === "P2003") {
      return sendError(res, 400, "Invalid room type");
    }

    console.error("Admin create room error:", error);
    return sendError(res, 500, "Failed to add room");
  }
};

// =====================================================
// UPDATE ROOM
// =====================================================

// PATCH /api/admin/rooms/:id
export const updateRoom = async (req, res) => {
  try {
    const validation = updateRoomSchema.safeParse(req.body);

    if (!validation.success) {
      return sendError(res, 400, "Nothing valid to update");
    }

    const roomId = req.params.id;
    const updates = validation.data;

    const existingRoom = await prisma.room.findUnique({
      where: {
        id: roomId,
      },
      select: {
        id: true,
      },
    });

    if (!existingRoom) {
      return sendError(res, 404, "Room not found");
    }

    if (updates.roomTypeId) {
      const roomType = await prisma.roomType.findUnique({
        where: {
          id: updates.roomTypeId,
        },
        select: {
          id: true,
          isActive: true,
        },
      });

      if (!roomType) {
        return sendError(res, 404, "Room type not found");
      }

      if (!roomType.isActive) {
        return sendError(res, 400, "Cannot assign an inactive room type");
      }
    }

    const room = await prisma.room.update({
      where: {
        id: roomId,
      },
      data: updates,
      include: {
        roomType: {
          select: {
            id: true,
            name: true,
            basePrice: true,
            maxOccupancy: true,
          },
        },
      },
    });

    return res.status(200).json({
      success: true,
      message: "Room updated successfully",
      data: room,
    });
  } catch (error) {
    if (error.code === "P2025") {
      return sendError(res, 404, "Room not found");
    }

    if (error.code === "P2002") {
      return sendError(res, 409, "A room with this number already exists");
    }

    if (error.code === "P2003") {
      return sendError(res, 400, "Invalid room type");
    }

    console.error("Admin update room error:", error);
    return sendError(res, 500, "Failed to update room");
  }
};

// =====================================================
// DELETE ROOM
// =====================================================

// DELETE /api/admin/rooms/:id
// Rooms with booking history cannot be deleted.
// They should be marked Out of Service instead.

export const deleteRoom = async (req, res) => {
  try {
    const roomId = req.params.id;

    const result = await prisma.$transaction(async (tx) => {
      // Serialize deletion against concurrent room allocations.
      const lockedRooms = await tx.$queryRaw`
        SELECT id
        FROM "Room"
        WHERE id = ${roomId}
        FOR UPDATE
      `;

      if (lockedRooms.length === 0) {
        return { status: "NOT_FOUND" };
      }

      const bookingCount = await tx.bookingRoom.count({
        where: {
          roomId,
        },
      });

      if (bookingCount > 0) {
        return { status: "HAS_HISTORY" };
      }

      await tx.room.delete({
        where: {
          id: roomId,
        },
      });

      return { status: "DELETED" };
    });

    if (result.status === "NOT_FOUND") {
      return sendError(res, 404, "Room not found");
    }

    if (result.status === "HAS_HISTORY") {
      return sendError(
        res,
        409,
        "This room has booking history and cannot be deleted. Set it to Out of Service instead.",
      );
    }

    return res.status(200).json({
      success: true,
      message: "Room deleted successfully",
    });
  } catch (error) {
    if (error.code === "P2025") {
      return sendError(res, 404, "Room not found");
    }

    if (error.code === "P2003") {
      return sendError(
        res,
        409,
        "This room has related records and cannot be deleted",
      );
    }

    console.error("Admin delete room error:", error);
    return sendError(res, 500, "Failed to delete room");
  }
};
