import prisma from "../config/prisma.js";

const TIME_ZONE = "Asia/Kolkata";
const CHECKOUT_HOUR = 12;

const getIndiaDateTime = () => {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());

  return Object.fromEntries(
    parts
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, part.value]),
  );
};

export const processAutomaticCheckouts = async () => {
  const indiaTime = getIndiaDateTime();

  const currentMinutes = Number(indiaTime.hour) * 60 + Number(indiaTime.minute);

  // Automatic checkout starts at 12:00 PM Indian time.
  if (currentMinutes < CHECKOUT_HOUR * 60) {
    return 0;
  }

  // PostgreSQL DATE fields are represented here as UTC midnight.
  const today = new Date(
    `${indiaTime.year}-${indiaTime.month}-${indiaTime.day}T00:00:00.000Z`,
  );

  return prisma.$transaction(
    async (tx) => {
      const dueBookings = await tx.booking.findMany({
        where: {
          status: "CHECKED_IN",
          checkOut: {
            lte: today,
          },
        },
        select: {
          id: true,
          bookingCode: true,
        },
      });

      let processedCount = 0;

      for (const booking of dueBookings) {
        // Only one scheduler execution can successfully process a booking.
        const updated = await tx.booking.updateMany({
          where: {
            id: booking.id,
            status: "CHECKED_IN",
          },
          data: {
            status: "CHECKED_OUT",
            checkedOutAt: new Date(),
          },
        });

        if (updated.count !== 1) {
          continue;
        }

        // Release every room assigned to this booking.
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

        processedCount++;

        console.log(`Automatic checkout completed: ${booking.bookingCode}`);
      }

      return processedCount;
    },
    {
      maxWait: 10000,
      timeout: 30000,
    },
  );
};

let checkoutInterval = null;
let checkoutRunning = false;

export const startAutomaticCheckoutScheduler = () => {
  if (checkoutInterval) {
    return;
  }

  const runCheckout = async () => {
    if (checkoutRunning) {
      return;
    }

    checkoutRunning = true;

    try {
      const count = await processAutomaticCheckouts();

      if (count > 0) {
        console.log(`Automatic checkout completed for ${count} booking(s).`);
      }
    } catch (error) {
      console.error("Automatic checkout scheduler error:", error);
    } finally {
      checkoutRunning = false;
    }
  };

  console.log("Automatic checkout scheduler started (12:00 PM Asia/Kolkata).");

  // Run once on startup to catch up if the server was offline at noon.
  void runCheckout();

  // Check every minute after startup.
  checkoutInterval = setInterval(runCheckout, 60 * 1000);
};
