const mongoose = require("mongoose");

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ["admin", "hod", "faculty", "student"], required: true },
  department: { type: String, enum: ["ALL", "BCA", "BSc", "MCA"], required: true },
  status: { type: String, enum: ["pending", "approved", "rejected"], default: "pending" },
  phone: { type: String, trim: true, maxlength: 30, default: "" },
  bio: { type: String, trim: true, maxlength: 500, default: "" },
  passwordResetCodeHash: { type: String, select: false },
  passwordResetExpiresAt: { type: Date, select: false },
  passwordResetRequestedAt: { type: Date, select: false },
  passwordResetAttempts: { type: Number, default: 0, select: false },
}, { timestamps: true });

module.exports = mongoose.model("User", userSchema);
