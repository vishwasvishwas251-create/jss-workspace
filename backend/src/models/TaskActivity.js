const mongoose = require("mongoose");

const taskActivitySchema = new mongoose.Schema({
  taskId: { type: String, required: true, index: true },
  taskTitle: { type: String, required: true },
  department: { type: String, enum: ["BCA", "BSc", "MCA"], required: true, index: true },
  action: { type: String, enum: ["created", "joined", "left", "commented", "status_changed", "updated", "deleted"], required: true },
  fromStatus: { type: String, default: "" },
  toStatus: { type: String, default: "" },
  actor: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  actorName: { type: String, required: true },
  audience: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
}, { timestamps: { createdAt: true, updatedAt: false } });

taskActivitySchema.index({ department: 1, createdAt: -1 });
taskActivitySchema.index({ audience: 1, createdAt: -1 });
module.exports = mongoose.model("TaskActivity", taskActivitySchema);
