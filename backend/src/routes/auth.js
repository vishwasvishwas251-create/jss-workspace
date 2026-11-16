const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const nodemailer = require("nodemailer");
const User = require("../models/User");
const { authenticate } = require("../middleware/auth");
const router = express.Router();
const departments = ["BCA", "BSc", "MCA"];
const publicUser = (user) => ({ id: user._id, name: user.name, email: user.email, role: user.role, department: user.department, phone: user.phone || "", bio: user.bio || "" });
const resetHash = (email, code) => crypto.createHmac("sha256", process.env.JWT_SECRET).update(`${email}:${code}`).digest("hex");

function smtpConfigured() {
  return Boolean(process.env.SMTP_USER && process.env.SMTP_APP_PASSWORD);
}

async function sendResetEmail(email, code) {
  const subject = "Your JSS Workplace password reset code";
  const text = `Your JSS Workplace password reset code is ${code}. It expires in 10 minutes. If you did not request it, ignore this email.`;
  const html = `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#172c43"><h2>JSS Workplace password reset</h2><p>Enter this one-time code in the app to choose a new password:</p><p style="font-size:32px;font-weight:bold;letter-spacing:7px;color:#f47721">${code}</p><p>This code expires in 10 minutes. If you did not request it, you can ignore this message.</p></div>`;

  if (smtpConfigured()) {
    const port = Number(process.env.SMTP_PORT || 465);
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST || "smtp.gmail.com",
      port,
      secure: port === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_APP_PASSWORD },
    });
    await transporter.sendMail({
      from: process.env.MAIL_FROM || process.env.SMTP_USER,
      to: email,
      subject,
      text,
      html,
    });
    return;
  }

  if (!process.env.RESEND_API_KEY || !process.env.MAIL_FROM) {
    throw new Error("No password-reset email provider is configured");
  }
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: process.env.MAIL_FROM, to: [email], subject, text, html }),
  });
  if (!response.ok) throw new Error(`Resend returned HTTP ${response.status}`);
}

router.post("/forgot-password", async (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ message: "Enter a valid account email." });
  if (!smtpConfigured() && (!process.env.RESEND_API_KEY || !process.env.MAIL_FROM)) return res.status(503).json({ message: "Password reset email is not configured. Contact the administrator." });
  const generic = { message: "If an account exists for that email, a reset code has been sent. Check your inbox and spam folder." };
  try {
    const user = await User.findOne({ email }).select("+passwordResetRequestedAt +passwordResetCodeHash +passwordResetExpiresAt +passwordResetAttempts");
    if (!user) return res.json(generic);
    if (user.passwordResetRequestedAt && Date.now() - user.passwordResetRequestedAt.getTime() < 60_000) return res.json({ message: "If an account exists, it may already have a recent code. Use that code or wait one minute before requesting another." });
    const code = String(crypto.randomInt(10_000_000, 100_000_000));
    user.passwordResetCodeHash = resetHash(email, code);
    user.passwordResetExpiresAt = new Date(Date.now() + 10 * 60_000);
    user.passwordResetRequestedAt = new Date();
    user.passwordResetAttempts = 0;
    await user.save();
    try { await sendResetEmail(email, code); }
    catch (error) {
      user.passwordResetCodeHash = undefined;
      user.passwordResetExpiresAt = undefined;
      await user.save();
      console.error("Password reset email delivery failed:", error.message);
      return res.status(503).json({ message: "The reset email could not be sent. Check the email service setup or contact the administrator." });
    }
    return res.json(generic);
  } catch (error) {
    console.error("Password reset request failed:", error.message);
    return res.status(503).json({ message: "The reset request could not be completed. Try again later." });
  }
});

router.post("/reset-password", async (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  const code = String(req.body.code || "").trim();
  const password = String(req.body.password || "");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^\d{8}$/.test(code)) return res.status(400).json({ message: "Enter the account email and 8-digit reset code." });
  if (password.length < 10) return res.status(400).json({ message: "Choose a new password with at least 10 characters." });
  try {
    const user = await User.findOne({ email }).select("+passwordHash +passwordResetCodeHash +passwordResetExpiresAt +passwordResetAttempts");
    if (!user || !user.passwordResetCodeHash || !user.passwordResetExpiresAt || user.passwordResetExpiresAt < new Date()) return res.status(400).json({ message: "That code is invalid or expired. Request a new one." });
    if (user.passwordResetAttempts >= 5) {
      user.passwordResetCodeHash = undefined; user.passwordResetExpiresAt = undefined; await user.save();
      return res.status(429).json({ message: "Too many incorrect attempts. Request a new code." });
    }
    const supplied = Buffer.from(resetHash(email, code));
    const expected = Buffer.from(user.passwordResetCodeHash);
    const valid = supplied.length === expected.length && crypto.timingSafeEqual(supplied, expected);
    if (!valid) {
      user.passwordResetAttempts += 1;
      if (user.passwordResetAttempts >= 5) { user.passwordResetCodeHash = undefined; user.passwordResetExpiresAt = undefined; await user.save(); return res.status(429).json({ message: "Too many incorrect attempts. Request a new code." }); }
      await user.save(); return res.status(400).json({ message: "That code is incorrect or expired." });
    }
    user.passwordHash = await bcrypt.hash(password, 12);
    user.passwordResetCodeHash = undefined;
    user.passwordResetExpiresAt = undefined;
    user.passwordResetAttempts = 0;
    await user.save();
    return res.json({ message: "Password updated. Sign in with your new password." });
  } catch (error) {
    console.error("Password reset failed:", error.message);
    return res.status(503).json({ message: "The password could not be reset. Try again later." });
  }
});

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
    const user = await User.findOne({ email }).select("+passwordHash name email role department status phone bio");
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) return res.status(401).json({ message: "Email or password is incorrect." });
    if (user.status !== "approved") return res.status(403).json({ message: user.status === "pending" ? "Your account is waiting for administrator approval." : "This account was not approved." });
    const token = jwt.sign({ sub: user._id.toString() }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || "7d" });
    res.json({ token, user: publicUser(user) });
  } catch (error) { next(error); }
});

router.get("/me", authenticate, (req, res) => res.json({ user: publicUser(req.user) }));

router.patch("/profile", authenticate, async (req, res, next) => {
  try {
    const name = typeof req.body.name === "string" ? req.body.name.trim() : req.user.name;
    const phone = typeof req.body.phone === "string" ? req.body.phone.trim() : (req.user.phone || "");
    const bio = typeof req.body.bio === "string" ? req.body.bio.trim() : (req.user.bio || "");
    if (!name || name.length > 100) return res.status(400).json({ message: "Name must be between 1 and 100 characters." });
    if (phone.length > 30 || bio.length > 500) return res.status(400).json({ message: "Phone is limited to 30 characters and bio to 500 characters." });
    req.user.name = name;
    req.user.phone = phone;
    req.user.bio = bio;
    await req.user.save();
    return res.json({ user: publicUser(req.user) });
  } catch (error) { next(error); }
});
module.exports = router;
