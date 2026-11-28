
import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { randomUUID } from "node:crypto";

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL,
});

const prisma = new PrismaClient({ adapter });

const roomTypes = [
  {
    name: "Standard",
    description: "2-person room with attached bathroom",
    maxOccupancy: 2,
    basePrice: "1200",
    roomNumbers: ["101", "102", "103"],
  },
  {
    name: "Deluxe",
    description: "Deluxe room for 2 people",
    maxOccupancy: 2,
    basePrice: "1500",
    roomNumbers: ["104"],
  },
  {
    name: "Triple",
    description: "Room for 3 people",
    maxOccupancy: 3,
    basePrice: "1600",
    roomNumbers: ["105"],
  },
  {
    name: "Deluxe 3-Person",
    description: "Deluxe room for 3 people",
    maxOccupancy: 3,
    basePrice: "1800",
    roomNumbers: ["106"],
  },
  {
    name: "Family Suite",
    description: "Family suite for up to 5 people",
    maxOccupancy: 5,
    basePrice: "2500",
    roomNumbers: ["107"],
  },
];

async function main() {
  for (const type of roomTypes) {
    const roomType = await prisma.roomType.upsert({
      where: { name: type.name },
      update: {
        description: type.description,
        maxOccupancy: type.maxOccupancy,
        basePrice: type.basePrice,
        isActive: true,
      },
      create: {
        name: type.name,
        description: type.description,
        maxOccupancy: type.maxOccupancy,
        basePrice: type.basePrice,
      },
    });

    for (const roomNumber of type.roomNumbers) {
      await prisma.room.upsert({
        where: { roomNumber },
        update: {
          roomTypeId: roomType.id,
          isActive: true,
        },
        create: {
          roomNumber,
          roomTypeId: roomType.id,
        },
      });
    }
  }

  await prisma.addOn.upsert({
    where: { name: "Self-service Kitchen" },
    update: {
      description:
        "Self-service kitchen with utensils, gas, water and service boy assistance",
      price: "600",
      billingUnit: "PER_NIGHT",
      isActive: true,
    },
    create: {
      name: "Self-service Kitchen",
      description:
        "Self-service kitchen with utensils, gas, water and service boy assistance",
      price: "600",
      billingUnit: "PER_NIGHT",
    },
  });

  await prisma.appSettings.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      gstEnabled: false,
      gstRate: "0",
      advancePercentage: 50,
      cancellationWindowHours: 48,
      timezone: "Asia/Kolkata",
    },
  });

  console.log("Room inventory and kitchen add-on seeded successfully!");
}

main()
  .catch((error) => {
    console.error("Seeding failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

 
await prisma.addOn.upsert({
  where: { name: "Self-service Kitchen" },
  update: {
    description:
      "Self-service kitchen with utensils, gas, water and service boy assistance",
    price: "600",
    billingUnit: "PER_NIGHT",
    isActive: true,
  },
  create: {
    name: "Self-service Kitchen",
    description:
      "Self-service kitchen with utensils, gas, water and service boy assistance",
    price: "600",
    billingUnit: "PER_NIGHT",
    isActive: true,
  },
});
