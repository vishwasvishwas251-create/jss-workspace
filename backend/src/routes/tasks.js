const express = require("express");
const mongoose = require("mongoose");
const crypto = require("crypto");
const Task = require("../models/Task");
const TaskActivity = require("../models/TaskActivity");
const TaskComment = require("../models/TaskComment");
const User = require("../models/User");
const Notification = require("../models/Notification");
const { authenticate, allow } = require("../middleware/auth");
const router = express.Router();
router.use(authenticate);
const statuses = ["To Do", "In Progress", "In Review", "Done"];
const assignableRoles = { admin: ["faculty", "hod", "student"], hod: ["faculty", "student"], faculty: ["student"] };
const cleanIds = (ids) => [...new Set((Array.isArray(ids) ? ids : []).map(String))];
const emitTaskToAudience = (io, event, task, extraRooms = [], payloadOverride = null) => {
  const creatorId = String(task.createdBy?._id || task.createdBy || "");
  const rooms = [...new Set([`admin:${task.department}`, `hod:${task.department}`, creatorId && `user:${creatorId}`, ...(task.assignees || []).map((person) => `user:${String(person?._id || person)}`), ...extraRooms].filter(Boolean))];
  if (!rooms.length) return;
  let target = io.to(rooms[0]);
  for (const room of rooms.slice(1)) target = target.to(room);
  target.emit(event, payloadOverride || (event === "task:deleted" ? { id: String(task._id) } : { task }));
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

async function notifyAssignees(io, task, actor, recipientIds, kind = "task_assigned") {
  const ids = [...new Set(recipientIds.map(String).filter((id) => id && id !== String(actor._id)))];
  if (!ids.length) return;
  const message = kind === "task_updated" ? `${actor.name} added you to an updated task.` : `${actor.name} assigned you a task.`;
  const rows = ids.map((recipient) => ({ recipient, taskId: task._id, kind, title: task.title, message }));
  try {
    const notifications = await Notification.insertMany(rows);
    if (io) notifications.forEach((notification) => io.to(`user:${notification.recipient}`).emit("notification:new", { notification }));
  } catch (error) { console.error("Task notification write failed:", error.message); }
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
    // HODs oversee the workflow inside their own department. Other users see
    // only tasks they created or were assigned; department isolation remains.
    if (!(["admin", "hod"].includes(req.user.role))) filter.$or = [{ createdBy: req.user._id }, { assignees: req.user._id }];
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
    } else if (req.user.role === "hod") {
      filter.department = req.user.department;
    } else {
      filter.department = req.user.department;
      filter.audience = req.user._id;
    }
    const activities = await TaskActivity.find(filter).sort({ createdAt: -1 }).limit(100).lean();
    res.json({ activities });
  } catch (error) { next(error); }
});

async function findVisibleTask(taskId, user) {
  if (!mongoose.isValidObjectId(taskId)) return null;
  const filter = { _id: taskId };
  if (user.role === "hod") filter.department = user.department;
  else if (user.role !== "admin") {
    filter.department = user.department;
    filter.$or = [{ createdBy: user._id }, { assignees: user._id }];
  }
  return Task.findOne(filter);
}

router.get("/:id", async (req, res, next) => {
  try {
    const task = await findVisibleTask(req.params.id, req.user);
    if (!task) return res.status(404).json({ message: "Task not found or you do not have access." });
    const populated = await taskView(Task.findById(task._id));
    res.json({ task: populated, inviteCode: populated.inviteCode });
  } catch (error) { next(error); }
});

router.get("/:id/comments", async (req, res, next) => {
  try {
    const task = await findVisibleTask(req.params.id, req.user);
    if (!task) return res.status(404).json({ message: "Task not found or you do not have access." });
    const comments = await TaskComment.find({ taskId: task._id }).sort({ createdAt: 1 }).lean();
    res.json({ comments });
  } catch (error) { next(error); }
});

router.post("/:id/comments", async (req, res, next) => {
  try {
    const task = await findVisibleTask(req.params.id, req.user);
    if (!task) return res.status(404).json({ message: "Task not found or you do not have access." });
    const body = String(req.body.body || "").trim();
    if (!body) return res.status(400).json({ message: "Write a comment first." });
    if (body.length > 2000) return res.status(400).json({ message: "Comments must be 2,000 characters or fewer." });
    const comment = await TaskComment.create({ taskId: task._id, department: task.department, body, actor: req.user._id, actorName: req.user.name, actorRole: req.user.role });
    await recordActivity(task, req.user, "commented");
    emitTaskToAudience(req.app.get("io"), "task:comment", task, [], { taskId: String(task._id), comment: comment.toObject() });
    res.status(201).json({ comment });
  } catch (error) { next(error); }
});

router.post("/join", async (req, res, next) => {
  try {
    const inviteCode = String(req.body.inviteCode || "").trim().toUpperCase();
    if (!inviteCode) return res.status(400).json({ message: "Enter a task invite code." });
    const task = await Task.findOne({ inviteCode });
    if (!task) return res.status(404).json({ message: "That invite code was not found." });
    if (req.user.role === "admin" || req.user.department !== task.department || req.user.role !== task.assigneeRole) {
      return res.status(403).json({ message: "This task invite is for approved users of the matching role and department." });
    }
    if (task.assignees.some((id) => String(id) === String(req.user._id))) return res.json({ task: await taskView(Task.findById(task._id)), alreadyJoined: true });
    task.assignees.push(req.user._id);
    await task.save();
    await recordActivity(task, req.user, "joined");
    const populated = await taskView(Task.findById(task._id));
    emitTaskToAudience(req.app.get("io"), "task:updated", populated);
    res.json({ task: populated });
  } catch (error) { next(error); }
});

router.post("/:id/leave", async (req, res, next) => {
  try {
    if (req.user.role === "admin") return res.status(403).json({ message: "Administrators cannot leave participant tasks." });
    const task = await Task.findOneAndUpdate({ _id: req.params.id, department: req.user.department, assignees: req.user._id }, { $pull: { assignees: req.user._id } }, { new: true });
    if (!task) return res.status(404).json({ message: "You are not assigned to this task." });
    await recordActivity(task, req.user, "left");
    const populated = await taskView(Task.findById(task._id));
    emitTaskToAudience(req.app.get("io"), "task:updated", populated, [`user:${req.user._id}`]);
    res.json({ task: populated });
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
    const task = await Task.create({ title: title.trim(), description, department, priority, assigneeRole, assignees: checked.users.map((u) => u._id), inviteCode: crypto.randomBytes(8).toString("hex").toUpperCase(), createdBy: req.user._id, dueDate: dueDate || null });
    await recordActivity(task, req.user, "created");
    await notifyAssignees(req.app.get("io"), task, req.user, checked.users.map((u) => u._id));
    const populated = await taskView(Task.findById(task._id));
    emitTaskToAudience(req.app.get("io"), "task:created", populated);
    // Return inviteCode explicitly as well as within task to keep older mobile
    // clients from displaying an undefined value after a successful create.
    res.status(201).json({ task: populated, inviteCode: populated.inviteCode });
  } catch (error) { next(error); }
});

router.patch("/:id/status", async (req, res, next) => {
  try {
    if (req.user.role === "admin") return res.status(403).json({ message: "Only people assigned to a task can change its status." });
    const { status } = req.body;
    if (!statuses.includes(status)) return res.status(400).json({ message: "Choose a valid board column." });
    const filter = { _id: req.params.id };
    filter.department = req.user.department;
    filter.assignees = req.user._id;
    const previousTask = await Task.findOne(filter);
    if (!previousTask) return res.status(404).json({ message: "This task is not assigned to your account." });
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
    const newlyAssigned = (task.assignees || []).map(String).filter((id) => !previousAssigneeIds.includes(id));
    if (newlyAssigned.length) await notifyAssignees(req.app.get("io"), task, req.user, newlyAssigned, "task_updated");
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
