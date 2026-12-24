import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { z } from "zod";
import prisma from "../config/prisma.js";
import { releaseExpiredHolds } from "../utils/booking.utils.js";
import { randomUUID } from "node:crypto";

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
const updateRoomTypePriceSchema = z.object({
  basePrice: z.coerce
    .number()
    .finite()
    .positive("Price must be greater than zero")
    .max(10000000, "Price is too high"),
});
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
// UPDATE ROOM TYPE PRICE
// =====================================================

// PATCH /api/admin/room-types/:id/price
export const updateRoomTypePrice = async (req, res) => {
  try {
    const validation = updateRoomTypePriceSchema.safeParse(req.body);

    if (!validation.success) {
      return sendError(
        res,
        400,
        validation.error.issues[0]?.message || "Invalid room price",
      );
    }

    const roomTypeId = req.params.id;
    const { basePrice } = validation.data;

    const existingRoomType = await prisma.roomType.findUnique({
      where: { id: roomTypeId },
      select: { id: true },
    });

    if (!existingRoomType) {
      return sendError(res, 404, "Room type not found");
    }

    const updatedRoomType = await prisma.roomType.update({
      where: { id: roomTypeId },
      data: { basePrice },
      select: {
        id: true,
        name: true,
        basePrice: true,
        maxOccupancy: true,
      },
    });

    return res.status(200).json({
      success: true,
      message: "Room price updated successfully",
      data: updatedRoomType,
    });
  } catch (error) {
    if (error.code === "P2025") {
      return sendError(res, 404, "Room type not found");
    }

    console.error("Admin update room type price error:", error);

    return sendError(res, 500, "Failed to update room price");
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

// =====================================================
// OFFLINE ROOM BOOKINGS / ROOM BLOCKS
// =====================================================

const createRoomBlockSchema = z
  .object({
    startAt: z.iso.datetime({ offset: true }),
    endAt: z.iso.datetime({ offset: true }),
    guestName: z.string().trim().min(1).max(100),
    guestEmail: z.email().trim().toLowerCase(),
    guestPhone: z.string().trim().min(1).max(30),
    guestsCount: z.coerce.number().int().positive().max(100),
  })
  .refine(
    (data) => new Date(data.startAt).getTime() < new Date(data.endAt).getTime(),
    {
      message: "Checkout must be after check-in",
      path: ["endAt"],
    },
  );

const getIndiaDateOnly = (value) => {
  const date = new Date(value);

  const ymd = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);

  return new Date(`${ymd}T00:00:00.000Z`);
};
// GET /api/admin/rooms/:id/blocks
// Returns active and cancelled blocks for a room.
export const getRoomBlocks = async (req, res) => {
  try {
    const room = await prisma.room.findUnique({
      where: { id: req.params.id },
      select: { id: true, roomNumber: true },
    });

    if (!room) {
      return sendError(res, 404, "Room not found");
    }

    const [legacyBlocks, offlineBookings] = await Promise.all([
      prisma.roomBlock.findMany({
        where: { roomId: room.id },
        orderBy: { startAt: "desc" },
      }),

      prisma.booking.findMany({
        where: {
          source: "OFFLINE_ENTRY",
          bookingRooms: {
            some: { roomId: room.id },
          },
        },
        include: {
          bookingRooms: {
            where: { roomId: room.id },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    const bookingEntries = offlineBookings.map((booking) => {
      const allocation = booking.bookingRooms[0];

      return {
        id: booking.id,
        bookingCode: booking.bookingCode,
        source: booking.source,
        status: booking.status,
        startAt: allocation.checkInAt,
        endAt: allocation.checkOutAt,
        guestName: booking.guestName,
        guestPhone: booking.guestPhone,
        guestEmail: booking.guestEmail,
        guestsCount: booking.guestsCount,
        isActive: ["CONFIRMED", "CHECKED_IN"].includes(booking.status),
        isBooking: true,
      };
    });

    const data = [...bookingEntries, ...legacyBlocks].sort(
      (a, b) => new Date(b.startAt).getTime() - new Date(a.startAt).getTime(),
    );

    return res.status(200).json({
      success: true,
      room,
      count: data.length,
      data,
    });
  } catch (error) {
    console.error("Admin get room reservations error:", error);
    return sendError(res, 500, "Failed to load room reservations");
  }
};

// POST /api/admin/rooms/:id/blocks
// Creates an offline booking for one physical room.
export const createRoomBlock = async (req, res) => {
  try {
    const validation = createRoomBlockSchema.safeParse(req.body);

    if (!validation.success) {
      return sendError(
        res,
        400,
        validation.error.issues[0]?.message ||
          "Invalid offline booking details",
      );
    }

    const roomId = req.params.id;

    const { startAt, endAt, guestName, guestEmail, guestPhone, guestsCount } =
      validation.data;

    const start = new Date(startAt);
    const end = new Date(endAt);

    const checkIn = getIndiaDateOnly(start);
    const checkOut = getIndiaDateOnly(end);

    const result = await prisma.$transaction(
      async (tx) => {
        const lockedRooms = await tx.$queryRaw`
          SELECT id
          FROM "Room"
          WHERE id = ${roomId}
          FOR UPDATE
        `;

        if (lockedRooms.length === 0) {
          return { error: "ROOM_NOT_FOUND" };
        }

        const room = await tx.room.findUnique({
          where: { id: roomId },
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

        if (!room || !room.isActive) {
          return { error: "ROOM_INACTIVE" };
        }

        if (guestsCount > room.roomType.maxOccupancy) {
          return { error: "OCCUPANCY_EXCEEDED" };
        }

        // Existing online reservations retain their original
        // date-based reservation behavior. Offline bookings
        // are checked using their exact timestamps.
        const bookingConflicts = await tx.$queryRaw`
          SELECT br.id
          FROM "BookingRoom" br
          WHERE br."roomId" = ${roomId}
            AND br."reservationStatus" IN ('HELD', 'CONFIRMED')
            AND (
              (
                br."checkInAt" IS NOT NULL
                AND br."checkOutAt" IS NOT NULL
                AND br."checkInAt" < ${end}
                AND br."checkOutAt" > ${start}
              )
              OR
              (
                (
                  br."checkInAt" IS NULL
                  OR br."checkOutAt" IS NULL
                )
                AND (br."checkIn"::timestamp AT TIME ZONE 'UTC') < ${end}
                AND (br."checkOut"::timestamp AT TIME ZONE 'UTC') > ${start}
              )
            )
          LIMIT 1
        `;

        if (bookingConflicts.length > 0) {
          return { error: "BOOKING_CONFLICT" };
        }

        // Continue respecting historical active RoomBlocks.
        const blockConflict = await tx.roomBlock.findFirst({
          where: {
            roomId,
            isActive: true,
            startAt: { lt: end },
            endAt: { gt: start },
          },
          select: { id: true },
        });

        if (blockConflict) {
          return { error: "BLOCK_CONFLICT" };
        }

        const zero = 0;

        const booking = await tx.booking.create({
          data: {
            bookingCode: `OFF-${randomUUID().slice(0, 12).toUpperCase()}`,

            source: "OFFLINE_ENTRY",
            status: "CONFIRMED",

            guestName,
            guestEmail,
            guestPhone,
            guestsCount,

            checkIn,
            checkOut,

            subtotal: zero,
            taxRate: zero,
            taxAmount: zero,
            totalAmount: zero,
            advanceAmount: zero,
            balanceAmount: zero,

            confirmedAt: new Date(),
            cancellationDeadline: start,

            bookingRooms: {
              create: {
                roomId,
                nightlyRate: zero,
                guestsCount,
                checkIn,
                checkOut,
                checkInAt: start,
                checkOutAt: end,
                reservationStatus: "CONFIRMED",
              },
            },
          },
          include: adminBookingInclude,
        });

        return { booking };
      },
      {
        isolationLevel: "Serializable",
        timeout: 30000,
      },
    );

    if (result.error === "ROOM_NOT_FOUND") {
      return sendError(res, 404, "Room not found");
    }

    if (result.error === "ROOM_INACTIVE") {
      return sendError(res, 409, "This room is out of service");
    }

    if (result.error === "OCCUPANCY_EXCEEDED") {
      return sendError(
        res,
        400,
        "Guest count exceeds this room's maximum occupancy",
      );
    }

    if (result.error === "BOOKING_CONFLICT") {
      return sendError(
        res,
        409,
        "This room already has a booking during that period",
      );
    }

    if (result.error === "BLOCK_CONFLICT") {
      return sendError(
        res,
        409,
        "This room has an existing historical room block during that period",
      );
    }

    return res.status(201).json({
      success: true,
      message: "Offline booking created successfully",
      data: result.booking,
    });
  } catch (error) {
    if (error.code === "P2034") {
      return sendError(
        res,
        409,
        "The room was updated by another request. Please try again.",
      );
    }

    console.error("Admin create offline booking error:", error);
    return sendError(res, 500, "Failed to create offline booking");
  }
};

// PATCH /api/admin/blocks/:id/cancel
// Soft-cancels a block. The record remains as history.
export const cancelRoomBlock = async (req, res) => {
  try {
    const booking = await prisma.booking.findFirst({
      where: {
        id: req.params.id,
        source: "OFFLINE_ENTRY",
      },
    });

    if (booking) {
      if (booking.status !== "CONFIRMED") {
        return sendError(
          res,
          409,
          "Only confirmed offline bookings can be cancelled here",
        );
      }

      const result = await prisma.$transaction(async (tx) => {
        const updated = await tx.booking.updateMany({
          where: {
            id: booking.id,
            status: "CONFIRMED",
          },
          data: {
            status: "CANCELLED",
            cancelledAt: new Date(),
            cancellationReason: "Cancelled by admin",
          },
        });

        if (updated.count !== 1) {
          return false;
        }

        await tx.bookingRoom.updateMany({
          where: {
            bookingId: booking.id,
            reservationStatus: "CONFIRMED",
          },
          data: {
            reservationStatus: "RELEASED",
          },
        });

        return true;
      });

      if (!result) {
        return sendError(res, 409, "Booking has already changed");
      }

      const updatedBooking = await prisma.booking.findUnique({
        where: { id: booking.id },
        include: adminBookingInclude,
      });

      return res.status(200).json({
        success: true,
        message: "Offline booking cancelled successfully",
        data: updatedBooking,
      });
    }

    // Legacy RoomBlock cancellation remains supported.
    const existingBlock = await prisma.roomBlock.findUnique({
      where: { id: req.params.id },
    });

    if (!existingBlock) {
      return sendError(res, 404, "Reservation not found");
    }

    if (!existingBlock.isActive) {
      return sendError(res, 409, "This reservation is already cancelled");
    }

    const updated = await prisma.roomBlock.updateMany({
      where: {
        id: existingBlock.id,
        isActive: true,
      },
      data: { isActive: false },
    });

    if (updated.count !== 1) {
      return sendError(res, 409, "Reservation has already changed");
    }

    return res.status(200).json({
      success: true,
      message: "Historical room block cancelled successfully",
    });
  } catch (error) {
    console.error("Admin cancel offline reservation error:", error);
    return sendError(res, 500, "Failed to cancel reservation");
  }
};
