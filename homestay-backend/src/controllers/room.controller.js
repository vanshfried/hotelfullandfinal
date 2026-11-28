
import prisma from "../config/prisma.js";

export const getRooms = async (req, res) => {
  try {
    const roomTypes = await prisma.roomType.findMany({
      where: {
        isActive: true,
      },
      include: {
        rooms: {
          where: {
            isActive: true,
          },
          select: {
            id: true,
          },
        },
      },
      orderBy: {
        basePrice: "asc",
      },
    });

    const rooms = roomTypes.map((roomType) => ({
      id: roomType.id,
      name: roomType.name,
      description: roomType.description,
      maxOccupancy: roomType.maxOccupancy,
      pricePerNight: roomType.basePrice,
      totalRooms: roomType.rooms.length,
    }));

    res.json({
      success: true,
      count: rooms.length,
      data: rooms,
    });
  } catch (error) {
    console.error("Error fetching rooms:", error);

    res.status(500).json({
      success: false,
      message: "Failed to fetch rooms",
    });
  }
};
