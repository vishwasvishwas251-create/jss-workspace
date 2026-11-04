require("dotenv").config();
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const User = require("../src/models/User");

async function run() {
  if (!process.env.MONGO_URI || !process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD) throw new Error("Set MONGO_URI, ADMIN_EMAIL and ADMIN_PASSWORD in backend/.env first.");
  if (process.env.ADMIN_PASSWORD.length < 16) throw new Error("ADMIN_PASSWORD must be at least 16 characters.");
  await mongoose.connect(process.env.MONGO_URI);
  const email = process.env.ADMIN_EMAIL.trim().toLowerCase();
  const passwordHash = await bcrypt.hash(process.env.ADMIN_PASSWORD, 12);
  await User.updateOne({ email }, { $set: { email, name: "JSS Workplace Admin", passwordHash, role: "admin", department: "ALL", status: "approved" } }, { upsert: true, runValidators: true });
  console.log(`Admin account provisioned for ${email}. Keep its password private.`);
  await mongoose.disconnect();
}
run().catch((error) => { console.error("Admin provisioning failed:", error.message); process.exitCode = 1; mongoose.disconnect().catch(() => {}); });
