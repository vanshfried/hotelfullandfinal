
import prisma from "../config/prisma.js";
import { z } from "zod";
import { releaseExpiredHolds } from "../utils/booking.utils.js";

const availabilitySchema = z.object({
  checkIn: z.string().date(),
  checkOut: z.string().date(),
});

export const getAvailability = async (req, res) => {
  try {
    // 1. Validate incoming dates
    const validation = availabilitySchema.safeParse(req.query);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid dates. Use YYYY-MM-DD format.",
        errors: validation.error.issues,
      });
    }

    const { checkIn, checkOut } = validation.data;

    // 2. Convert dates into Date objects
    const startDate = new Date(`${checkIn}T00:00:00.000Z`);
    const endDate = new Date(`${checkOut}T00:00:00.000Z`);

    // 3. Check date range
    if (startDate >= endDate) {
      return res.status(400).json({
        success: false,
        message: "Check-out must be after check-in.",
      });
    }

    // 4. Fetch active room categories and their physical rooms
    const roomTypes = await prisma.$transaction(async (tx) => {
      await releaseExpiredHolds(tx);

      return tx.roomType.findMany({
        where: {
          isActive: true,
        },
        include: {
          rooms: {
            where: {
              isActive: true,
            },
            include: {
              bookingRooms: {
                where: {
                  reservationStatus: {
                    in: ["HELD", "CONFIRMED"],
                  },
                  checkIn: {
                    lt: endDate,
                  },
                  checkOut: {
                    gt: startDate,
                  },
                },
                select: {
                  id: true,
                },
              },

              // Exclude rooms with overlapping active offline bookings.
              roomBlocks: {
                where: {
                  isActive: true,
                  startAt: {
                    lt: endDate,
                  },
                  endAt: {
                    gt: startDate,
                  },
                },
                select: {
                  id: true,
                },
              },
            },
          },
        },
        orderBy: {
          basePrice: "asc",
        },
      });
    });

    // 5. Calculate available rooms in each category
    const availability = roomTypes.map((roomType) => {
      const totalRooms = roomType.rooms.length;

      const bookedRooms = roomType.rooms.filter(
        (room) =>
          room.bookingRooms.length > 0 ||
          room.roomBlocks.length > 0,
      ).length;

      return {
        roomTypeId: roomType.id,
        name: roomType.name,
        description: roomType.description,
        maxOccupancy: roomType.maxOccupancy,
        pricePerNight: roomType.basePrice,
        totalRooms,
        bookedRooms,
        availableRooms: totalRooms - bookedRooms,
      };
    });

    // 6. Return response
    return res.json({
      success: true,
      checkIn,
      checkOut,
      nights: Math.round(
        (endDate - startDate) / (1000 * 60 * 60 * 24),
      ),
      data: availability,
    });
  } catch (error) {
    console.error("Availability error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to check room availability.",
    });
  }
};
