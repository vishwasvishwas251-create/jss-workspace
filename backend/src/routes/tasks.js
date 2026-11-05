const express = require("express");
const mongoose = require("mongoose");
const Task = require("../models/Task");
const TaskActivity = require("../models/TaskActivity");
const User = require("../models/User");
const { authenticate, allow } = require("../middleware/auth");
const router = express.Router();
router.use(authenticate);
const statuses = ["To Do", "In Progress", "In Review", "Done"];
const assignableRoles = { admin: ["faculty", "hod", "student"], hod: ["faculty", "student"], faculty: ["student"] };
const cleanIds = (ids) => [...new Set((Array.isArray(ids) ? ids : []).map(String))];
const emitTaskToAudience = (io, event, task, extraRooms = []) => {
  const creatorId = String(task.createdBy?._id || task.createdBy || "");
  const rooms = [...new Set([`admin:${task.department}`, creatorId && `user:${creatorId}`, ...(task.assignees || []).map((person) => `user:${String(person?._id || person)}`), ...extraRooms].filter(Boolean))];
  if (!rooms.length) return;
  let target = io.to(rooms[0]);
  for (const room of rooms.slice(1)) target = target.to(room);
  target.emit(event, event === "task:deleted" ? { id: String(task._id) } : { task });
};
const validAssignees = async (ids, role, department, creatorRole) => {
  if (!(assignableRoles[creatorRole] || []).includes(role)) return { error: "You cannot assign tasks to that account type." };
  if (ids.some((id) => !mongoose.isValidObjectId(id))) return { error: "An assignee is invalid." };
  const users = ids.length ? await User.find({ _id: { $in: ids }, department, status: "approved", role }).select("_id") : [];
  return users.length === ids.length ? { users } : { error: `Choose approved ${role === "hod" ? "HODs" : `${role}s`} from this department.` };
};
const taskView = (query) => query.populate("assignees", "name email department").populate("createdBy", "name email");
async function recordActivity(task, actor, action, fromStatus = "", toStatus = "") {
  const audience = new Set([task.createdBy, ...(task.assignees || []), actor._id]
    .filter(Boolean)
    .map((person) => String(person?._id || person)));
  try {
    await TaskActivity.create({
      taskId: String(task._id),
      taskTitle: task.title,
      department: task.department,
      action,
      fromStatus,
      toStatus,
      actor: actor._id,
      actorName: actor.name,
      audience: [...audience],
    });
  } catch (error) {
    console.error("Task activity write failed:", error.message);
  }
}

router.get("/members", allow("admin", "faculty", "hod"), async (req, res, next) => {
  try {
    const department = req.user.role === "admin" ? req.query.department : req.user.department;
    if (!(["BCA", "BSc", "MCA"].includes(department))) return res.status(400).json({ message: "Select a department." });
    const users = await User.find({ department, status: "approved", role: { $in: ["student", "faculty", "hod"] } }).select("name email role department").sort({ name: 1 });
    res.json({ users });
  } catch (error) { next(error); }
});

router.get("/", async (req, res, next) => {
  try {
    const department = req.user.role === "admin" ? (req.query.department || "BCA") : req.user.department;
    if (req.user.role !== "admin" && req.query.department && req.query.department !== req.user.department) return res.status(403).json({ message: "You can only view your department." });
    if (!(["BCA", "BSc", "MCA"].includes(department))) return res.status(400).json({ message: "Select a department." });
    const filter = { department };
    if (req.user.role !== "admin") filter.$or = [{ createdBy: req.user._id }, { assignees: req.user._id }];
    const tasks = await taskView(Task.find(filter).sort({ updatedAt: -1 }));
    res.json({ tasks, department });
  } catch (error) { next(error); }
});

router.get("/history", async (req, res, next) => {
  try {
    const filter = {};
    if (req.user.role === "admin") {
      if (req.query.department) {
        if (!["BCA", "BSc", "MCA"].includes(req.query.department)) return res.status(400).json({ message: "Choose BCA, BSc, or MCA." });
        filter.department = req.query.department;
      }
    } else {
      filter.department = req.user.department;
      filter.audience = req.user._id;
    }
    const activities = await TaskActivity.find(filter).sort({ createdAt: -1 }).limit(100).lean();
    res.json({ activities });
  } catch (error) { next(error); }
});

router.post("/", allow("admin", "faculty", "hod"), async (req, res, next) => {
  try {
    const { title, description = "", priority = "Medium", assignees = [], assigneeRole = "student", dueDate = null } = req.body;
    if (!title?.trim()) return res.status(400).json({ message: "Task title is required." });
    const department = req.user.role === "admin" ? req.body.department : req.user.department;
    if (!(["BCA", "BSc", "MCA"].includes(department))) return res.status(400).json({ message: "Choose a department." });
    if (!(["Low", "Medium", "High", "Urgent"].includes(priority))) return res.status(400).json({ message: "Choose a valid priority." });
    const ids = cleanIds(assignees);
    const checked = await validAssignees(ids, assigneeRole, department, req.user.role);
    if (checked.error) return res.status(403).json({ message: checked.error });
    const task = await Task.create({ title: title.trim(), description, department, priority, assigneeRole, assignees: checked.users.map((u) => u._id), createdBy: req.user._id, dueDate: dueDate || null });
    await recordActivity(task, req.user, "created");
    const populated = await taskView(Task.findById(task._id));
    emitTaskToAudience(req.app.get("io"), "task:created", populated);
    res.status(201).json({ task: populated });
  } catch (error) { next(error); }
});

router.patch("/:id/status", async (req, res, next) => {
  try {
    const { status } = req.body;
    if (!statuses.includes(status)) return res.status(400).json({ message: "Choose a valid board column." });
    const filter = { _id: req.params.id };
    if (req.user.role !== "admin") {
      filter.department = req.user.department;
      filter.$or = req.user.role === "student" ? [{ assignees: req.user._id }] : [{ createdBy: req.user._id }, { assignees: req.user._id }];
    }
    const previousTask = await Task.findOne(filter);
    if (!previousTask) return res.status(404).json({ message: "Task not found or not assigned to you." });
    const task = await Task.findByIdAndUpdate(previousTask._id, { status }, { new: true, runValidators: true });
    await recordActivity(task, req.user, "status_changed", previousTask.status, task.status);
    const populated = await taskView(Task.findById(task._id));
    emitTaskToAudience(req.app.get("io"), "task:updated", populated);
    res.json({ task: populated });
  } catch (error) { next(error); }
});

router.patch("/:id", allow("admin", "faculty", "hod"), async (req, res, next) => {
  try {
    const filter = { _id: req.params.id };
    if (req.user.role !== "admin") { filter.department = req.user.department; filter.createdBy = req.user._id; }
    const changes = {};
    const previousTask = await Task.findOne(filter);
    if (!previousTask) return res.status(404).json({ message: "Task not found." });
    let previousAssigneeIds = previousTask.assignees.map((person) => String(person));
    for (const key of ["title", "description", "priority", "dueDate"]) if (req.body[key] !== undefined) changes[key] = req.body[key];
    if (req.body.assignees !== undefined || req.body.assigneeRole !== undefined) {
      const role = req.body.assigneeRole || previousTask.assigneeRole || "student";
      const ids = cleanIds(req.body.assignees);
      const checked = await validAssignees(ids, role, previousTask.department, req.user.role);
      if (checked.error) return res.status(403).json({ message: checked.error });
      changes.assigneeRole = role;
      changes.assignees = checked.users.map((user) => user._id);
    }
    const task = await Task.findOneAndUpdate(filter, changes, { new: true, runValidators: true });
    if (!task) return res.status(404).json({ message: "Task not found." });
    await recordActivity(task, req.user, "updated");
    const populated = await taskView(Task.findById(task._id));
    emitTaskToAudience(req.app.get("io"), "task:updated", populated, previousAssigneeIds.map((id) => `user:${id}`));
    res.json({ task: populated });
  } catch (error) { next(error); }
});

router.delete("/:id", allow("admin", "faculty", "hod"), async (req, res, next) => {
  try {
    const filter = { _id: req.params.id };
    if (req.user.role !== "admin") { filter.department = req.user.department; filter.createdBy = req.user._id; }
    const task = await Task.findOneAndDelete(filter);
    if (!task) return res.status(404).json({ message: "Task not found." });
    await recordActivity(task, req.user, "deleted");
    emitTaskToAudience(req.app.get("io"), "task:deleted", task);
    res.json({ ok: true });
  } catch (error) { next(error); }
});

module.exports = router;
