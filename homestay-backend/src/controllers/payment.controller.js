import { createHmac, timingSafeEqual } from "node:crypto";
import prisma from "../config/prisma.js";
import razorpay from "../config/razorpay.js";
import { z } from "zod";

const createOrderSchema = z.object({
  bookingId: z.string().min(1),
});

export const createPaymentOrder = async (req, res) => {
  try {
    // 1. Validate booking ID
    const validation = createOrderSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid booking ID.",
      });
    }

    const { bookingId } = validation.data;

    // 2. Find booking
    // 2. Find booking belonging to the authenticated customer
    const booking = await prisma.booking.findFirst({
      where: {
        id: bookingId,
        customerId: req.customerId,
      },
      include: {
        payments: true,
      },
    });

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: "Booking not found.",
      });
    }

    // 3. Check booking status
    if (booking.status !== "PENDING_PAYMENT") {
      return res.status(400).json({
        success: false,
        message: "This booking is not awaiting payment.",
      });
    }

    if (!booking.expiresAt || booking.expiresAt <= new Date()) {
      return res.status(400).json({
        success: false,
        message: "Booking payment window has expired.",
      });
    }

    // 4. Check for an existing advance payment order
    const existingPayment = booking.payments.find(
      (payment) =>
        payment.purpose === "ADVANCE" &&
        payment.status === "CREATED" &&
        payment.providerOrderId,
    );

    if (existingPayment) {
      return res.status(200).json({
        success: true,
        message: "Payment order already exists.",
        data: {
          orderId: existingPayment.providerOrderId,
          amount: Math.round(Number(existingPayment.amount) * 100),
          currency: "INR",
          keyId: process.env.RAZORPAY_KEY_ID,
        },
      });
    }

    // 5. Calculate advance amount in paise
    const amountInPaise = Math.round(Number(booking.advanceAmount) * 100);

    if (amountInPaise <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid payment amount.",
      });
    }

    // 6. Create Razorpay order
    const razorpayOrder = await razorpay.orders.create({
      amount: amountInPaise,
      currency: "INR",
      receipt: booking.bookingCode,
      notes: {
        bookingId: booking.id,
        bookingCode: booking.bookingCode,
      },
    });

    // 7. Save payment record
    const payment = await prisma.payment.create({
      data: {
        bookingId: booking.id,
        purpose: "ADVANCE",
        method: "RAZORPAY",
        provider: "RAZORPAY",
        providerOrderId: razorpayOrder.id,
        amount: booking.advanceAmount,
        currency: "INR",
        status: "CREATED",
      },
    });

    // 8. Send order details to frontend
    return res.status(201).json({
      success: true,
      message: "Payment order created successfully.",
      data: {
        orderId: razorpayOrder.id,
        amount: razorpayOrder.amount,
        currency: razorpayOrder.currency,
        keyId: process.env.RAZORPAY_KEY_ID,
      },
    });
  } catch (error) {
    console.error("Create payment order error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to create payment order.",
    });
  }
};

const verifyPaymentSchema = z.object({
  razorpay_order_id: z.string().min(1),
  razorpay_payment_id: z.string().min(1),
  razorpay_signature: z.string().regex(/^[a-f0-9]{64}$/i),
});

export const verifyPayment = async (req, res) => {
  try {
    // 1. Validate Razorpay response
    const validation = verifyPaymentSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid payment verification details.",
      });
    }

    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } =
      validation.data;

    // 2. Verify Razorpay signature
    const expectedSignature = createHmac(
      "sha256",
      process.env.RAZORPAY_KEY_SECRET,
    )
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest("hex");

    const expectedBuffer = Buffer.from(expectedSignature, "hex");
    const receivedBuffer = Buffer.from(razorpay_signature, "hex");

    if (
      expectedBuffer.length !== receivedBuffer.length ||
      !timingSafeEqual(expectedBuffer, receivedBuffer)
    ) {
      return res.status(400).json({
        success: false,
        message: "Payment signature verification failed.",
      });
    }

    // 3. Find payment order belonging to this customer
    const payment = await prisma.payment.findUnique({
      where: {
        providerOrderId: razorpay_order_id,
      },
      include: {
        booking: true,
      },
    });

    if (!payment || payment.booking.customerId !== req.customerId) {
      return res.status(404).json({
        success: false,
        message: "Payment order not found.",
      });
    }

    // 4. Check payment ID for duplicate verification
    if (payment.status === "CAPTURED") {
      if (payment.providerPaymentId !== razorpay_payment_id) {
        return res.status(409).json({
          success: false,
          message: "This order has already been paid with another payment.",
        });
      }

      return res.status(200).json({
        success: true,
        message: "Payment already verified.",
        data: {
          bookingId: payment.bookingId,
          bookingCode: payment.booking.bookingCode,
          bookingStatus: payment.booking.status,
          paymentStatus: payment.status,
        },
      });
    }

    if (payment.status !== "CREATED") {
      return res.status(400).json({
        success: false,
        message: "This payment cannot be verified.",
      });
    }

    // 5. Check booking status and expiry
    const booking = payment.booking;

    if (booking.status !== "PENDING_PAYMENT") {
      return res.status(400).json({
        success: false,
        message: "Booking is not awaiting payment.",
      });
    }

    if (!booking.expiresAt || booking.expiresAt <= new Date()) {
      return res.status(400).json({
        success: false,
        message: "Booking payment window has expired.",
      });
    }

    // 6. Fetch payment directly from Razorpay
    const razorpayPayment = await razorpay.payments.fetch(razorpay_payment_id);

    if (
      razorpayPayment.order_id !== razorpay_order_id ||
      razorpayPayment.amount !== Math.round(Number(payment.amount) * 100) ||
      razorpayPayment.currency !== payment.currency
    ) {
      return res.status(400).json({
        success: false,
        message: "Payment details do not match the booking.",
      });
    }

    // Only confirm a successfully captured payment
    if (razorpayPayment.status !== "captured") {
      return res.status(409).json({
        success: false,
        message: "Payment has not been captured yet.",
        paymentStatus: razorpayPayment.status,
      });
    }

    // 7. Confirm payment, booking and room reservations atomically
    await prisma.$transaction(async (tx) => {
      const paymentUpdate = await tx.payment.updateMany({
        where: {
          id: payment.id,
          status: "CREATED",
        },
        data: {
          providerPaymentId: razorpay_payment_id,
          status: "CAPTURED",
          capturedAt: new Date(),
        },
      });

      if (paymentUpdate.count !== 1) {
        throw new Error("PAYMENT_ALREADY_PROCESSED");
      }

      const bookingUpdate = await tx.booking.updateMany({
        where: {
          id: booking.id,
          status: "PENDING_PAYMENT",
        },
        data: {
          status: "CONFIRMED",
          confirmedAt: new Date(),
        },
      });

      if (bookingUpdate.count !== 1) {
        throw new Error("BOOKING_ALREADY_PROCESSED");
      }

      await tx.bookingRoom.updateMany({
        where: {
          bookingId: booking.id,
          reservationStatus: "HELD",
        },
        data: {
          reservationStatus: "CONFIRMED",
        },
      });
    });

    // 8. Send confirmation to frontend
    return res.status(200).json({
      success: true,
      message: "Payment verified and booking confirmed.",
      data: {
        bookingId: booking.id,
        bookingCode: booking.bookingCode,
        bookingStatus: "CONFIRMED",
        paymentStatus: "CAPTURED",
        paymentId: razorpay_payment_id,
      },
    });
  } catch (error) {
    console.error("Payment verification error:", error);

    if (
      error.message === "PAYMENT_ALREADY_PROCESSED" ||
      error.message === "BOOKING_ALREADY_PROCESSED"
    ) {
      return res.status(409).json({
        success: false,
        message:
          "Payment or booking was already processed. Please check your booking status.",
      });
    }

    return res.status(500).json({
      success: false,
      message:
        "Unable to verify payment. Please contact support if money was deducted.",
    });
  }
};
