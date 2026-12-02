import crypto from "node:crypto";
import Decimal from "decimal.js";
import prisma from "../config/prisma.js";

export const handleRazorpayWebhook = async (req, res) => {
  try {
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
    const signature = req.headers["x-razorpay-signature"];

    if (!webhookSecret || !signature || !Buffer.isBuffer(req.body)) {
      return res.status(400).json({
        success: false,
        message: "Invalid webhook configuration or payload.",
      });
    }

    // Verify the signature against the original raw request body.
    const expectedSignature = crypto
      .createHmac("sha256", webhookSecret)
      .update(req.body)
      .digest("hex");

    const received = Buffer.from(signature, "hex");
    const expected = Buffer.from(expectedSignature, "hex");

    if (
      received.length !== expected.length ||
      !crypto.timingSafeEqual(received, expected)
    ) {
      return res.status(401).json({
        success: false,
        message: "Invalid webhook signature.",
      });
    }

    const event = JSON.parse(req.body.toString("utf8"));

    if (!["refund.processed", "refund.failed"].includes(event.event)) {
      return res.status(200).json({
        success: true,
        message: "Event ignored.",
      });
    }

    const refundEntity = event.payload?.refund?.entity;

    if (
      !refundEntity?.id ||
      !refundEntity?.payment_id ||
      refundEntity.amount == null ||
      !refundEntity.currency
    ) {
      return res.status(400).json({
        success: false,
        message: "Incomplete refund details.",
      });
    }

    await prisma.$transaction(async (tx) => {
      // The notes fallback handles a webhook arriving before the
      // refund API response has saved providerRefundId.
      const refund = await tx.refund.findFirst({
        where: {
          OR: [
            { providerRefundId: refundEntity.id },
            ...(refundEntity.notes?.refundRecordId
              ? [{ id: refundEntity.notes.refundRecordId }]
              : []),
          ],
        },
        include: {
          payment: true,
        },
      });

      if (!refund) {
        throw new Error("REFUND_RECORD_NOT_FOUND");
      }

      // Verify that this event belongs to the expected payment.
      if (refund.payment.providerPaymentId !== refundEntity.payment_id) {
        throw new Error("REFUND_PAYMENT_MISMATCH");
      }

      // This integration currently handles INR payments.
      if (refundEntity.currency !== "INR") {
        throw new Error("REFUND_CURRENCY_MISMATCH");
      }

      const expectedAmountPaise = new Decimal(refund.amount.toString())
        .mul(100)
        .toDecimalPlaces(0);

      if (!expectedAmountPaise.equals(String(refundEntity.amount))) {
        throw new Error("REFUND_AMOUNT_MISMATCH");
      }

      // Ignore duplicate notifications and already-finalized refunds.
      if (refund.status !== "PENDING") return;

      if (event.event === "refund.failed") {
        await tx.refund.updateMany({
          where: {
            id: refund.id,
            status: "PENDING",
          },
          data: {
            providerRefundId: refundEntity.id,
            status: "FAILED",
          },
        });

        return;
      }

      // Mark the refund processed exactly once.
      const updated = await tx.refund.updateMany({
        where: {
          id: refund.id,
          status: "PENDING",
        },
        data: {
          providerRefundId: refundEntity.id,
          status: "PROCESSED",
          processedAt: new Date(),
        },
      });

      if (updated.count !== 1) return;

      const newRefundedAmount = new Decimal(
        refund.payment.refundedAmount.toString(),
      )
        .plus(refund.amount)
        .toDecimalPlaces(2);

      const paymentAmount = new Decimal(refund.payment.amount.toString());

      await tx.payment.update({
        where: {
          id: refund.paymentId,
        },
        data: {
          refundedAmount: newRefundedAmount,
          status: newRefundedAmount.greaterThanOrEqualTo(paymentAmount)
            ? "REFUNDED"
            : "PARTIALLY_REFUNDED",
        },
      });
    });

    return res.status(200).json({
      success: true,
      message: "Webhook processed.",
    });
  } catch (error) {
    if (error.message === "REFUND_RECORD_NOT_FOUND") {
      console.error("Razorpay webhook: refund record not found.");

      // Ask Razorpay to retry rather than silently losing the event.
      return res.status(500).json({
        success: false,
        message: "Refund record not found. Please retry.",
      });
    }

    if (
      [
        "REFUND_PAYMENT_MISMATCH",
        "REFUND_CURRENCY_MISMATCH",
        "REFUND_AMOUNT_MISMATCH",
      ].includes(error.message)
    ) {
      console.error("Razorpay webhook validation failed:", error.message);

      return res.status(400).json({
        success: false,
        message: "Refund details did not match our records.",
      });
    }

    console.error("Razorpay webhook error:", error);

    return res.status(500).json({
      success: false,
      message: "Webhook processing failed.",
    });
  }
};
