import Razorpay from "razorpay";

const keyId = process.env.RAZORPAY_KEY_ID;
const keySecret = process.env.RAZORPAY_KEY_SECRET;

console.log("Razorpay Key ID:", keyId);
console.log("Key Secret Loaded:", Boolean(keySecret));
console.log("Test Mode:", keyId?.startsWith("rzp_test_"));

if (!keyId || !keySecret) {
  throw new Error("Razorpay API credentials are missing.");
}

const razorpay = new Razorpay({
  key_id: keyId,
  key_secret: keySecret,
});

export default razorpay;