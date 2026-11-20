const express = require("express");
const User = require("../models/User");
const ApprovalHistory = require("../models/ApprovalHistory");
const { authenticate, allow } = require("../middleware/auth");
const router = express.Router();
router.use(authenticate, allow("admin"));

router.get("/pending", async (_req, res, next) => {
  try {
    const users = await User.find({ status: "pending" }).select("name email role department createdAt").sort({ createdAt: 1 });
    res.json({ users });
  } catch (error) { next(error); }
});

router.get("/approval-history", async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.department) {
      if (!["BCA", "BSc", "MCA"].includes(req.query.department)) return res.status(400).json({ message: "Choose BCA, BSc, or MCA." });
      filter.department = req.query.department;
    }
    const entries = await ApprovalHistory.find(filter).sort({ createdAt: -1 }).limit(100).lean();
    res.json({ entries });
  } catch (error) { next(error); }
});

router.patch("/users/:id/approval", async (req, res, next) => {
  try {
    const { status } = req.body;
    if (!["approved", "rejected"].includes(status)) return res.status(400).json({ message: "Choose approved or rejected." });
    const reason = String(req.body.reason || "").trim().slice(0, 500);
    const user = await User.findByIdAndUpdate(req.params.id, { status }, { new: true, runValidators: true })
      .select("name email role department status");
    if (!user) return res.status(404).json({ message: "User not found." });
    await ApprovalHistory.create({
      accountId: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      department: user.department,
      decision: status,
      reason,
      reviewedBy: req.user._id,
      reviewerName: req.user.name,
    });
    if (status === "approved") req.app.get("io").to(`managers:${user.department}`).emit("members:changed", { department: user.department });
    res.json({ user });
  } catch (error) { next(error); }
});
module.exports = router;
