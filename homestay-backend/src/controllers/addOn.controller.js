
import prisma from "../config/prisma.js";

export const getActiveAddOns = async (req, res) => {
  try {
    const addOns = await prisma.addOn.findMany({
      where: {
        isActive: true,
      },
      orderBy: {
        name: "asc",
      },
      select: {
        id: true,
        name: true,
        description: true,
        price: true,
        billingUnit: true,
      },
    });

    return res.status(200).json({
      success: true,
      count: addOns.length,
      data: addOns,
    });
  } catch (error) {
    console.error("Failed to fetch add-ons:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch add-ons",
    });
  }
};
