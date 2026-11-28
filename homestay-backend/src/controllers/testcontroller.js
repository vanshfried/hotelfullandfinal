// src/controllers/testcontroller.js
import razorpay from "../config/razorpay.js";
import { calculateBill } from "../utils/billing.js";

export const createBillingTest = async (req, res) => {
  try {
    const bill = calculateBill({
      baseAmount: 500,
      serviceFee: 50,
      taxPercentage: 18,
    });

    const order = await razorpay.orders.create({
      amount: bill.totalAmount * 100,
      currency: "INR",
      receipt: `bill_${Date.now()}`,
    });

    return res.status(201).json({
      success: true,
      bill,
      razorpayOrder: order,
    });

  } catch (error) {
    console.error(error);

    return res.status(500).json({
      success: false,
      message: "Billing test failed",
    });
  }
};