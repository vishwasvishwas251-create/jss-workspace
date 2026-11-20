const mongoose = require("mongoose");

const approvalHistorySchema = new mongoose.Schema({
  accountId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  name: { type: String, required: true },
  email: { type: String, required: true, lowercase: true },
  role: { type: String, enum: ["student", "faculty", "hod"], required: true },
  department: { type: String, enum: ["BCA", "BSc", "MCA"], required: true, index: true },
  decision: { type: String, enum: ["approved", "rejected"], required: true },
  reason: { type: String, trim: true, maxlength: 500, default: "" },
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  reviewerName: { type: String, required: true },
}, { timestamps: true });

approvalHistorySchema.index({ createdAt: -1 });
module.exports = mongoose.model("ApprovalHistory", approvalHistorySchema);
