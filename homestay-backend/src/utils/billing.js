export const calculateBill = ({
  baseAmount,
  serviceFee = 0,
  taxPercentage = 18,
}) => {
  const subtotal = baseAmount + serviceFee;

  const taxAmount = Math.round(
    (subtotal * taxPercentage) / 100
  );

  const totalAmount = subtotal + taxAmount;

  return {
    baseAmount,
    serviceFee,
    subtotal,
    taxPercentage,
    taxAmount,
    totalAmount,
    currency: "INR",
  };
};