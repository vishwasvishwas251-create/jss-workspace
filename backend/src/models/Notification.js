const mongoose = require("mongoose");

const notificationSchema = new mongoose.Schema({
  recipient: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  taskId: { type: mongoose.Schema.Types.ObjectId, ref: "Task", default: null },
  kind: { type: String, enum: ["task_assigned", "task_updated"], default: "task_assigned" },
  title: { type: String, required: true, maxlength: 160 },
  message: { type: String, required: true, maxlength: 300 },
  readAt: { type: Date, default: null, index: true },
}, { timestamps: true });

notificationSchema.index({ recipient: 1, createdAt: -1 });
module.exports = mongoose.model("Notification", notificationSchema);
