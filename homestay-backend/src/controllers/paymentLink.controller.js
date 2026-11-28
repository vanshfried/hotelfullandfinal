import razorpay from "../config/razorpay.js";
import { calculateBill } from "../utils/billing.js";
import crypto from "crypto";

export const createBillingPaymentLink = async (req, res) => {
  try {
    // 1. Generate bill
    const bill = calculateBill({
      baseAmount: 500,
      serviceFee: 50,
      taxPercentage: 18,
    });

    // 2. Generate unique reference
    const referenceId = `TEST${Date.now()}`;

    // 3. Create Razorpay Payment Link
    const paymentLink = await razorpay.paymentLink.create({
      amount: bill.totalAmount * 100,
      currency: "INR",
      accept_partial: false,
      reference_id: referenceId,
      description: "Test billing payment",
      customer: {
        name: "Test Customer",
        email: "test@example.com",
      },
      notify: {
        sms: false,
        email: false,
      },
      reminder_enable: false,
      notes: {
        base_amount: String(bill.baseAmount),
        service_fee: String(bill.serviceFee),
        tax_amount: String(bill.taxAmount),
        tax_percentage: String(bill.taxPercentage),
      },
    });

    // 4. Return payment URL
    return res.status(201).json({
      success: true,
      message: "Payment link created successfully",
      bill,
      payment: {
        paymentLinkId: paymentLink.id,
        paymentUrl: paymentLink.short_url,
        amount: paymentLink.amount,
        currency: paymentLink.currency,
        status: paymentLink.status,
      },
    });

  } catch (error) {
    console.error("Payment link creation error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to create payment link",
    });
  }
};