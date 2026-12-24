import prisma from "../config/prisma.js";
import { z } from "zod";
import { releaseExpiredHolds } from "../utils/booking.utils.js";
import { randomBytes } from "node:crypto";
import Decimal from "decimal.js";

// 1. Booking request validation
const bookingSchema = z
  .object({
    guestName: z.string().trim().min(2).max(100),

    guestEmail: z.string().trim().email(),

    guestPhone: z
      .string()
      .trim()
      .regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit Indian mobile number"),

    checkIn: z.string().date(),
    checkOut: z.string().date(),

    guestsCount: z.number().int().min(1).max(20),

    rooms: z
      .array(
        z.object({
          roomTypeId: z.string().min(1),
          quantity: z.number().int().min(1).max(7),
          guestsCount: z.number().int().min(1).max(20),
        }),
      )
      .min(1),

    addOns: z
      .array(
        z.object({
          addOnId: z.string().min(1),
          quantity: z.number().int().min(1).max(10),
        }),
      )
      .default([]),

    policyAccepted: z.literal(true),
  })
  .superRefine((data, ctx) => {
    const roomTypeIds = data.rooms.map((room) => room.roomTypeId);

    if (new Set(roomTypeIds).size !== roomTypeIds.length) {
      ctx.addIssue({
        code: "custom",
        message: "Each room category can only be selected once.",
        path: ["rooms"],
      });
    }

    const addOnIds = data.addOns.map((addOn) => addOn.addOnId);

    if (new Set(addOnIds).size !== addOnIds.length) {
      ctx.addIssue({
        code: "custom",
        message: "Each add-on can only be selected once.",
        path: ["addOns"],
      });
    }

    if (data.checkOut <= data.checkIn) {
      ctx.addIssue({
        code: "custom",
        message: "Check-out must be after check-in.",
        path: ["checkOut"],
      });
    }

    const indiaDate = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());

    if (data.checkIn < indiaDate) {
      ctx.addIssue({
        code: "custom",
        message: "Check-in date cannot be in the past.",
        path: ["checkIn"],
      });
    }

    const totalRoomGuests = data.rooms.reduce(
      (total, room) => total + room.guestsCount,
      0,
    );

    if (totalRoomGuests !== data.guestsCount) {
      ctx.addIssue({
        code: "custom",
        message: "Guest count must match the total guests assigned to rooms.",
        path: ["guestsCount"],
      });
    }
  });

// 2. Validate booking rules against database inventory
const validateBookingRules = (data, roomTypes) => {
  const errors = [];

  for (const requestedRoom of data.rooms) {
    const roomType = roomTypes.find(
      (type) => type.id === requestedRoom.roomTypeId,
    );

    if (!roomType) {
      errors.push(`Invalid room type: ${requestedRoom.roomTypeId}`);
      continue;
    }

    if (requestedRoom.quantity > roomType.rooms.length) {
      errors.push(`Not enough physical rooms for ${roomType.name}.`);
    }

    const minimumGuests = requestedRoom.quantity;
    const maximumGuests = requestedRoom.quantity * roomType.maxOccupancy;

    if (
      requestedRoom.guestsCount < minimumGuests ||
      requestedRoom.guestsCount > maximumGuests
    ) {
      errors.push(`Invalid guest allocation for ${roomType.name}.`);
    }
  }

  return errors;
};

// 3. Fetch room types, add-ons and application settings
const getBookingData = async (data) => {
  const requestedRoomTypeIds = data.rooms.map((room) => room.roomTypeId);

  const requestedAddOnIds = data.addOns.map((addOn) => addOn.addOnId);

  const [roomTypes, addOns, settings] = await Promise.all([
    prisma.roomType.findMany({
      where: {
        id: { in: requestedRoomTypeIds },
        isActive: true,
      },
      include: {
        rooms: {
          where: { isActive: true },
          select: {
            id: true,
            roomNumber: true,
          },
        },
      },
    }),

    prisma.addOn.findMany({
      where: {
        id: { in: requestedAddOnIds },
        isActive: true,
      },
    }),

    prisma.appSettings.findUnique({
      where: { id: "default" },
    }),
  ]);

  return {
    roomTypes,
    addOns,
    settings,
  };
};

// 4. Calculate booking price using Decimal.js
const calculateBookingPrice = (data, roomTypes, addOns, settings) => {
  const checkIn = new Date(`${data.checkIn}T00:00:00.000Z`);
  const checkOut = new Date(`${data.checkOut}T00:00:00.000Z`);

  const nights = Math.round((checkOut - checkIn) / (1000 * 60 * 60 * 24));

  const roomTotal = data.rooms.reduce((total, requestedRoom) => {
    const roomType = roomTypes.find(
      (type) => type.id === requestedRoom.roomTypeId,
    );

    return total.plus(
      new Decimal(roomType.basePrice.toString())
        .mul(requestedRoom.quantity)
        .mul(nights),
    );
  }, new Decimal(0));

  const addOnTotal = data.addOns.reduce((total, requestedAddOn) => {
    const addOn = addOns.find((item) => item.id === requestedAddOn.addOnId);

    const multiplier = addOn.billingUnit === "PER_NIGHT" ? nights : 1;

    return total.plus(
      new Decimal(addOn.price.toString())
        .mul(requestedAddOn.quantity)
        .mul(multiplier),
    );
  }, new Decimal(0));

  const subtotal = roomTotal.plus(addOnTotal);

  const taxRate = settings.gstEnabled
    ? new Decimal(settings.gstRate.toString())
    : new Decimal(0);

  const taxAmount = subtotal
    .mul(taxRate)
    .div(100)
    .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

  const totalAmount = subtotal.plus(taxAmount);

  const advancePercentage = new Decimal(settings.advancePercentage.toString());

  const advanceAmount = totalAmount
    .mul(advancePercentage)
    .div(100)
    .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

  const balanceAmount = totalAmount.minus(advanceAmount);

  return {
    nights,
    roomTotal: roomTotal.toFixed(2),
    addOnTotal: addOnTotal.toFixed(2),
    subtotal: subtotal.toFixed(2),
    taxRate: taxRate.toFixed(2),
    taxAmount: taxAmount.toFixed(2),
    totalAmount: totalAmount.toFixed(2),
    advanceAmount: advanceAmount.toFixed(2),
    balanceAmount: balanceAmount.toFixed(2),
  };
};

// 5. Allocate physical rooms
const allocateRooms = async (
  tx,
  data,
  roomTypes,
  checkIn,
  checkOut,
  bookingId,
) => {
  const allocatedRooms = [];

  for (const requestedRoom of data.rooms) {
    const roomType = roomTypes.find(
      (type) => type.id === requestedRoom.roomTypeId,
    );

    if (!roomType) {
      throw new Error("Invalid room category.");
    }
    // Lock rooms in this category so offline blocks and online
    // allocations cannot race against each other.
    await tx.$queryRaw`
  SELECT id
  FROM "Room"
  WHERE "roomTypeId" = ${roomType.id}
    AND "isActive" = true
  ORDER BY "roomNumber" ASC
  FOR UPDATE
`;

    const availableRooms = await tx.room.findMany({
      where: {
        roomTypeId: roomType.id,
        isActive: true,
        bookingRooms: {
          none: {
            reservationStatus: {
              in: ["HELD", "CONFIRMED"],
            },
            checkIn: {
              lt: checkOut,
            },
            checkOut: {
              gt: checkIn,
            },
          },
        },
        roomBlocks: {
          none: {
            isActive: true,
            startAt: {
              lt: checkOut,
            },
            endAt: {
              gt: checkIn,
            },
          },
        },
      },
      take: requestedRoom.quantity,
      orderBy: {
        roomNumber: "asc",
      },
    });

    if (availableRooms.length < requestedRoom.quantity) {
      const error = new Error(`Not enough ${roomType.name} rooms available.`);

      error.code = "ROOM_UNAVAILABLE";
      throw error;
    }

    for (let i = 0; i < availableRooms.length; i++) {
      const room = availableRooms[i];

      const guestsPerRoom = Math.floor(
        requestedRoom.guestsCount / requestedRoom.quantity,
      );

      const extraGuests = requestedRoom.guestsCount % requestedRoom.quantity;

      const guestsForThisRoom = guestsPerRoom + (i < extraGuests ? 1 : 0);

      allocatedRooms.push({
        bookingId,
        roomId: room.id,
        nightlyRate: roomType.basePrice,
        guestsCount: guestsForThisRoom,
        checkIn,
        checkOut,
        reservationStatus: "HELD",
      });
    }
  }

  await tx.bookingRoom.createMany({
    data: allocatedRooms,
  });

  return allocatedRooms;
};

// 6. Retry serializable transaction conflicts
const runBookingTransaction = async (callback) => {
  const maxAttempts = 3;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await prisma.$transaction(callback, {
        isolationLevel: "Serializable",
        maxWait: 5000,
        timeout: 10000,
      });
    } catch (error) {
      if (error.code !== "P2034" || attempt === maxAttempts) {
        throw error;
      }

      console.log(
        `Booking transaction conflict. Retrying (${attempt + 1}/${maxAttempts})...`,
      );
    }
  }
};

// 7. Create booking
export const createBooking = async (req, res) => {
  try {
    const validation = bookingSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid booking details.",
        errors: validation.error.issues,
      });
    }

    const data = validation.data;

    const { roomTypes, addOns, settings } = await getBookingData(data);

    if (!settings) {
      return res.status(500).json({
        success: false,
        message: "Application settings not configured.",
      });
    }

    if (roomTypes.length !== data.rooms.length) {
      return res.status(400).json({
        success: false,
        message: "One or more room categories are invalid or unavailable.",
      });
    }

    if (addOns.length !== data.addOns.length) {
      return res.status(400).json({
        success: false,
        message: "One or more add-ons are invalid or unavailable.",
      });
    }

    const errors = validateBookingRules(data, roomTypes);

    if (errors.length > 0) {
      return res.status(400).json({
        success: false,
        message: "Booking validation failed.",
        errors,
      });
    }

    const pricing = calculateBookingPrice(data, roomTypes, addOns, settings);

    const checkIn = new Date(`${data.checkIn}T00:00:00.000Z`);
    const checkOut = new Date(`${data.checkOut}T00:00:00.000Z`);

    const booking = await runBookingTransaction(async (tx) => {
      await releaseExpiredHolds(tx);

      const createdBooking = await tx.booking.create({
        data: {
          bookingCode: `HS${randomBytes(8).toString("hex").toUpperCase()}`,

          // Associate booking with the authenticated customer.
          customerId: req.customerId,
          guestName: data.guestName,
          guestEmail: data.guestEmail,
          guestPhone: data.guestPhone,
          checkIn,
          checkOut,
          guestsCount: data.guestsCount,
          subtotal: pricing.subtotal,
          taxRate: pricing.taxRate,
          taxAmount: pricing.taxAmount,
          totalAmount: pricing.totalAmount,
          advanceAmount: pricing.advanceAmount,
          balanceAmount: pricing.balanceAmount,
          cancellationDeadline: new Date(
            checkIn.getTime() -
              settings.cancellationWindowHours * 60 * 60 * 1000,
          ),
          expiresAt: new Date(Date.now() + 15 * 60 * 1000),
          policyAcceptedAt: new Date(),
        },
      });

      await allocateRooms(
        tx,
        data,
        roomTypes,
        checkIn,
        checkOut,
        createdBooking.id,
      );

      if (data.addOns.length > 0) {
        await tx.bookingAddOn.createMany({
          data: data.addOns.map((requestedAddOn) => {
            const addOn = addOns.find(
              (item) => item.id === requestedAddOn.addOnId,
            );

            const multiplier =
              addOn.billingUnit === "PER_NIGHT" ? pricing.nights : 1;

            return {
              bookingId: createdBooking.id,
              addOnId: addOn.id,
              name: addOn.name,
              unitPrice: addOn.price,
              quantity: requestedAddOn.quantity,
              nights: pricing.nights,
              totalPrice: new Decimal(addOn.price.toString())
                .mul(requestedAddOn.quantity)
                .mul(multiplier)
                .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
                .toFixed(2),
            };
          }),
        });
      }

      return createdBooking;
    });

    return res.status(201).json({
      success: true,
      message:
        "Booking created. Complete the advance payment within 15 minutes.",
      data: {
        bookingId: booking.id,
        bookingCode: booking.bookingCode,
        status: booking.status,
        expiresAt: booking.expiresAt,
        nights: pricing.nights,
        subtotal: pricing.subtotal,
        taxRate: pricing.taxRate,
        taxAmount: pricing.taxAmount,
        totalAmount: pricing.totalAmount,
        advanceAmount: pricing.advanceAmount,
        balanceAmount: pricing.balanceAmount,
      },
    });
  } catch (error) {
    console.error("Booking creation error:", error);

    if (error.code === "ROOM_UNAVAILABLE") {
      return res.status(409).json({
        success: false,
        message: error.message,
      });
    }

    if (error.code === "P2034") {
      return res.status(409).json({
        success: false,
        message:
          "Another booking was processed simultaneously. Please try again.",
      });
    }

    const databaseCode = String(error.meta?.code || error.cause?.code || "");

    const databaseMessage = String(
      error.meta?.message || error.cause?.message || error.message || "",
    );

    if (
      databaseCode === "23P01" ||
      databaseMessage.includes("23P01") ||
      databaseMessage.includes("no_overlapping_room_reservations")
    ) {
      return res.status(409).json({
        success: false,
        message: "Room availability changed. Please select your rooms again.",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to create booking. Please try again later.",
    });
  }
};

const getIndiaTodayStart = () => {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  return new Date(`${today}T00:00:00.000Z`);
};

const bookingDetailsInclude = {
  bookingRooms: {
    include: {
      room: {
        include: {
          roomType: true,
        },
      },
    },
    orderBy: {
      checkIn: "asc",
    },
  },

  addOns: true,

  payments: {
    include: {
      refunds: true,
    },
    orderBy: {
      createdAt: "desc",
    },
  },
};

// GET /api/bookings/my-bookings
export const getMyBookings = async (req, res) => {
  try {
    if (!req.customerId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    const today = getIndiaTodayStart();

    const bookings = await prisma.$transaction(async (tx) => {
      await releaseExpiredHolds(tx);

      return tx.booking.findMany({
        where: {
          customerId: req.customerId,
          status: {
            in: ["PENDING_PAYMENT", "CONFIRMED"],
          },
          checkOut: {
            gt: today,
          },
        },
        include: bookingDetailsInclude,
        orderBy: [{ checkIn: "asc" }, { createdAt: "desc" }],
      });
    });

    return res.status(200).json({
      success: true,
      count: bookings.length,
      data: bookings,
    });
  } catch (error) {
    console.error("Get my bookings error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch your bookings.",
    });
  }
};

// GET /api/bookings/history
export const getBookingHistory = async (req, res) => {
  try {
    if (!req.customerId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    const today = getIndiaTodayStart();

    const bookings = await prisma.$transaction(async (tx) => {
      await releaseExpiredHolds(tx);

      return tx.booking.findMany({
        where: {
          customerId: req.customerId,
          OR: [
            {
              status: {
                in: ["CANCELLED", "EXPIRED", "NO_SHOW"],
              },
            },
            {
              checkOut: {
                lte: today,
              },
            },
          ],
        },
        include: bookingDetailsInclude,
        orderBy: {
          createdAt: "desc",
        },
      });
    });

    return res.status(200).json({
      success: true,
      count: bookings.length,
      data: bookings,
    });
  } catch (error) {
    console.error("Get booking history error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch booking history.",
    });
  }
};
