import "dotenv/config";
import mongoose from "mongoose";
import { connectDB } from "../config/db.js";
import { User } from "../models/User.js";

const name = process.env.BOOTSTRAP_ADMIN_NAME?.trim();
const email = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;

if (!name || !email || !password) {
  throw new Error(
    "Set BOOTSTRAP_ADMIN_NAME, BOOTSTRAP_ADMIN_EMAIL, and BOOTSTRAP_ADMIN_PASSWORD before bootstrapping.",
  );
}
if (password.length < 12 || Buffer.byteLength(password, "utf8") > 72) {
  throw new Error("Bootstrap password must be 12–72 UTF-8 bytes.");
}

try {
  await connectDB();
  if (await User.exists({})) {
    throw new Error(
      "Bootstrap refused because users already exist. Existing workspace owners already have Admin access.",
    );
  }

  const admin = await User.create({
    name,
    email,
    password,
    role: "owner",
    company: process.env.BOOTSTRAP_ADMIN_COMPANY?.trim() || "",
  });
  console.log(`Initial Admin created for ${admin.email}.`);
} catch (error) {
  console.error(`Admin bootstrap failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}
