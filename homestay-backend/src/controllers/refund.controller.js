import { randomUUID } from "node:crypto";
import Decimal from "decimal.js";
import prisma from "../config/prisma.js";
import razorpay from "../config/razorpay.js";
import { z } from "zod";

const cancellationSchema = z.object({
  reason: z.string().trim().max(500).optional(),
});

// Check-in dates are stored as date-only values.
// The cutoff is 24 hours before midnight at the start
// of the check-in date in India.
const getCancellationCutoff = (checkIn) => {
  const date = new Date(checkIn);

  const dateString = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);

  const [year, month, day] = dateString.split("-").map(Number);

  const checkInMidnightIST =
    Date.UTC(year, month - 1, day) - 5.5 * 60 * 60 * 1000;

  return new Date(checkInMidnightIST - 24 * 60 * 60 * 1000);
};

export const cancelBookingAndRefund = async (req, res) => {
  try {
    if (!req.customerId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    const validation = cancellationSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid cancellation details.",
      });
    }

    const booking = await prisma.booking.findFirst({
      where: {
        id: req.params.id,
        customerId: req.customerId,
      },
      include: {
        payments: {
          include: {
            refunds: true,
          },
        },
      },
    });

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: "Booking not found.",
      });
    }

    if (booking.status !== "CONFIRMED") {
      return res.status(409).json({
        success: false,
        message: "Only confirmed bookings can be cancelled.",
      });
    }

    const now = new Date();
    const cutoff = getCancellationCutoff(booking.checkIn);

    // Calculate the refund percentage.
    const bookingCreatedAt = new Date(booking.createdAt);

    if (Number.isNaN(bookingCreatedAt.getTime())) {
      return res.status(409).json({
        success: false,
        message: "Unable to determine the booking creation date.",
      });
    }

    const oneHourAfterBooking = bookingCreatedAt.getTime() + 60 * 60 * 1000;

    let refundPercentage = 0;

    if (now <= oneHourAfterBooking && now <= cutoff) {
      refundPercentage = 90;
    } else if (now < cutoff) {
      refundPercentage = 50;
    }

    // Find captured advance payment.
    const capturedPayments = booking.payments.filter(
      (payment) =>
        payment.status === "CAPTURED" ||
        payment.status === "PARTIALLY_REFUNDED",
    );

    if (capturedPayments.length === 0) {
      return res.status(400).json({
        success: false,
        message: "No captured payment was found for this booking.",
      });
    }

    // Current system collects one advance payment.
    if (capturedPayments.length !== 1) {
      return res.status(409).json({
        success: false,
        message: "Multiple captured payments require manual refund processing.",
      });
    }

    const payment = capturedPayments[0];

    if (payment.provider !== "RAZORPAY" || !payment.providerPaymentId) {
      return res.status(400).json({
        success: false,
        message: "This payment cannot be refunded automatically.",
      });
    }

    const pendingRefund = payment.refunds.some(
      (refund) => refund.status === "PENDING",
    );

    if (pendingRefund) {
      return res.status(409).json({
        success: false,
        message: "A refund is already being processed for this payment.",
      });
    }

    const paidPaise = Math.round(Number(payment.amount) * 100);

    const alreadyRefundedPaise = Math.round(
      Number(payment.refundedAmount || 0) * 100,
    );

    // Calculate the total refund entitlement from the captured advance.
    const targetRefundPaise = Math.round(paidPaise * (refundPercentage / 100));

    // Subtract anything already refunded.
    const refundPaise = Math.max(0, targetRefundPaise - alreadyRefundedPaise);

    const paidAmount = new Decimal(payment.amount.toString());

    const refundAmount = new Decimal(refundPaise).div(100).toDecimalPlaces(2);

    const totalRefundedAfterCancellation = new Decimal(
      alreadyRefundedPaise + refundPaise,
    ).div(100);

    const cancellationFee = paidAmount
      .minus(totalRefundedAfterCancellation)
      .toDecimalPlaces(2);

    const idempotencyKey = randomUUID();

    // Cancel booking, create refund record when applicable,
    // and release rooms atomically.
    const reservation = await prisma.$transaction(async (tx) => {
      const updatedBooking = await tx.booking.updateMany({
        where: {
          id: booking.id,
          customerId: req.customerId,
          status: "CONFIRMED",
        },
        data: {
          status: "CANCELLED",
          cancelledAt: now,
          cancellationReason: validation.data.reason || "Customer cancellation",
          refundAmount,
        },
      });

      if (updatedBooking.count !== 1) {
        throw new Error("BOOKING_ALREADY_CANCELLED");
      }

      let refund = null;

      if (refundPaise > 0) {
        refund = await tx.refund.create({
          data: {
            paymentId: payment.id,
            idempotencyKey,
            amount: refundAmount,
            status: "PENDING",
            reason: validation.data.reason || "Customer cancellation",
          },
        });
      }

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

      return refund;
    });

    // No refund is applicable. Cancellation is already complete.
    if (refundPaise === 0) {
      return res.status(200).json({
        success: true,
        message:
          "Booking cancelled. No refund is applicable under the cancellation policy.",
        data: {
          bookingId: booking.id,
          bookingCode: booking.bookingCode,
          bookingStatus: "CANCELLED",
          paidAmount: paidAmount.toFixed(2),
          refundPercentage,
          refundAmount: "0.00",
          cancellationFee: cancellationFee.toFixed(2),
          refundStatus: "NOT_APPLICABLE",
        },
      });
    }

    // Keep actual Razorpay refund calls behind the environment switch.
    if (process.env.ENABLE_RAZORPAY_REFUNDS !== "true") {
      return res.status(202).json({
        success: true,
        message:
          "Booking cancelled. Refund processing is disabled and requires verification.",
        data: {
          bookingId: booking.id,
          bookingCode: booking.bookingCode,
          bookingStatus: "CANCELLED",
          paidAmount: paidAmount.toFixed(2),
          refundPercentage,
          refundAmount: refundAmount.toFixed(2),
          cancellationFee: cancellationFee.toFixed(2),
          refundStatus: "PENDING",
          refundRecordId: reservation.id,
        },
      });
    }

    try {
      // Razorpay expects refund amount in paise.
      const razorpayRefund = await razorpay.payments.refund(
        payment.providerPaymentId,
        {
          amount: refundPaise,
          notes: {
            bookingId: booking.id,
            bookingCode: booking.bookingCode,
            refundRecordId: reservation.id,
          },
        },
      );

      if (!razorpayRefund?.id) {
        throw new Error("RAZORPAY_REFUND_ID_MISSING");
      }

      // Webhook owns final refund status updates.
      await prisma.refund.update({
        where: {
          id: reservation.id,
        },
        data: {
          providerRefundId: razorpayRefund.id,
        },
      });

      return res.status(200).json({
        success: true,
        message: "Booking cancelled. Your refund is being processed.",
        data: {
          bookingId: booking.id,
          bookingCode: booking.bookingCode,
          bookingStatus: "CANCELLED",
          paidAmount: paidAmount.toFixed(2),
          refundPercentage,
          refundAmount: refundAmount.toFixed(2),
          cancellationFee: cancellationFee.toFixed(2),
          refundStatus: "PENDING",
          razorpayRefundId: razorpayRefund.id,
        },
      });
    } catch (refundError) {
      console.error("Razorpay refund request error:", refundError);

      // Keep booking cancelled and refund pending.
      // Do not retry automatically because Razorpay may have accepted
      // the request even if the network response was lost.
      return res.status(202).json({
        success: true,
        message:
          "Your cancellation is recorded. Refund status requires verification.",
        data: {
          bookingId: booking.id,
          bookingCode: booking.bookingCode,
          bookingStatus: "CANCELLED",
          refundPercentage,
          refundAmount: refundAmount.toFixed(2),
          refundStatus: "PENDING",
          refundRecordId: reservation.id,
        },
      });
    }
  } catch (error) {
    if (error.message === "BOOKING_ALREADY_CANCELLED") {
      return res.status(409).json({
        success: false,
        message: "This booking has already been cancelled or changed.",
      });
    }

    console.error("Cancel booking and refund error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to cancel booking. Please try again later.",
    });
  }
};

export const getMyRefundHistory = async (req, res) => {
  try {
    if (!req.customerId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    const bookings = await prisma.booking.findMany({
      where: {
        customerId: req.customerId,
      },
      select: {
        id: true,
        bookingCode: true,
        checkIn: true,
        checkOut: true,
        status: true,
        payments: {
          select: {
            id: true,
            amount: true,
            provider: true,
            status: true,
            refunds: true,
          },
        },
      },
    });

    const refundHistory = bookings.flatMap((booking) =>
      booking.payments.flatMap((payment) =>
        payment.refunds.map((refund) => ({
          id: refund.id,
          bookingId: booking.id,
          bookingCode: booking.bookingCode,
          checkIn: booking.checkIn,
          checkOut: booking.checkOut,
          bookingStatus: booking.status,
          paymentId: payment.id,
          paymentAmount: payment.amount,
          paymentProvider: payment.provider,
          paymentStatus: payment.status,
          refundAmount: refund.amount,
          refundStatus: refund.status,
          refundReason: refund.reason,
          refundReference: refund.providerRefundId,
          requestedAt: refund.createdAt,
        })),
      ),
    );

    refundHistory.sort(
      (a, b) =>
        new Date(b.requestedAt).getTime() - new Date(a.requestedAt).getTime(),
    );

    return res.status(200).json({
      success: true,
      message: "Refund history fetched successfully.",
      data: refundHistory,
    });
  } catch (error) {
    console.error("Get customer refund history error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch refund history.",
    });
  }
};
