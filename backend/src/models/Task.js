const mongoose = require("mongoose");

const taskSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 160 },
  description: { type: String, default: "", maxlength: 4000 },
  department: { type: String, enum: ["BCA", "BSc", "MCA"], required: true, index: true },
  status: { type: String, enum: ["To Do", "In Progress", "In Review", "Done"], default: "To Do", index: true },
  priority: { type: String, enum: ["Low", "Medium", "High", "Urgent"], default: "Medium" },
  assigneeRole: { type: String, enum: ["student", "faculty", "hod"], default: "student" },
  assignees: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  inviteCode: { type: String, unique: true, sparse: true, uppercase: true, trim: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  dueDate: { type: Date, default: null },
}, { timestamps: true });

taskSchema.index({ department: 1, status: 1, updatedAt: -1 });
module.exports = mongoose.model("Task", taskSchema);
