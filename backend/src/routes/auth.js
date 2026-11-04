const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { authenticate } = require("../middleware/auth");
const router = express.Router();
const departments = ["BCA", "BSc", "MCA"];

router.post("/register", async (req, res, next) => {
  try {
    const { name, email, password, department, role } = req.body;
    if (!name?.trim() || !email?.trim() || typeof password !== "string" || password.length < 10) {
      return res.status(400).json({ message: "Enter your name and email, and choose a password of at least 10 characters." });
    }
    if (!departments.includes(department)) return res.status(400).json({ message: "Choose BCA, BSc, or MCA." });
    if (!["student", "faculty", "hod"].includes(role)) return res.status(400).json({ message: "Choose Student, Faculty, or HOD." });
    const normalizedEmail = email.trim().toLowerCase();
    if (await User.exists({ email: normalizedEmail })) return res.status(409).json({ message: "That email is already registered." });
    const passwordHash = await bcrypt.hash(password, 12);
    await User.create({ name: name.trim(), email: normalizedEmail, passwordHash, role, department, status: "pending" });
    res.status(201).json({ message: "Registration received. An administrator must approve your account." });
  } catch (error) { next(error); }
});

router.post("/login", async (req, res, next) => {
  try {
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");
    const user = await User.findOne({ email }).select("+passwordHash name email role department status");
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) return res.status(401).json({ message: "Email or password is incorrect." });
    if (user.status !== "approved") return res.status(403).json({ message: user.status === "pending" ? "Your account is waiting for administrator approval." : "This account was not approved." });
    const token = jwt.sign({ sub: user._id.toString() }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || "7d" });
    res.json({ token, user: { id: user._id, name: user.name, email: user.email, role: user.role, department: user.department } });
  } catch (error) { next(error); }
});

router.get("/me", authenticate, (req, res) => res.json({ user: { id: req.user._id, name: req.user.name, email: req.user.email, role: req.user.role, department: req.user.department } }));
module.exports = router;
