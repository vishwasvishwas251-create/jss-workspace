const mongoose = require("mongoose");

const taskCommentSchema = new mongoose.Schema({
  taskId: { type: mongoose.Schema.Types.ObjectId, ref: "Task", required: true, index: true },
  department: { type: String, enum: ["BCA", "BSc", "MCA"], required: true, index: true },
  body: { type: String, required: true, trim: true, maxlength: 2000 },
  actor: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  actorName: { type: String, required: true },
  actorRole: { type: String, enum: ["admin", "hod", "faculty", "student"], required: true },
}, { timestamps: true });

taskCommentSchema.index({ taskId: 1, createdAt: 1 });
module.exports = mongoose.model("TaskComment", taskCommentSchema);
