
import express from "express";
import { getActiveAddOns } from "../controllers/addOn.controller.js";

const router = express.Router();

router.get("/", getActiveAddOns);

export default router;
