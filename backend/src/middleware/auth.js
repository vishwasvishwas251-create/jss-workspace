const jwt = require("jsonwebtoken");
const User = require("../models/User");

async function authenticate(req, res, next) {
  try {
    const header = req.get("authorization") || "";
    if (!header.startsWith("Bearer ")) return res.status(401).json({ message: "Sign in required." });
    const claims = jwt.verify(header.slice(7), process.env.JWT_SECRET);
    const user = await User.findById(claims.sub).select("name email role department status phone bio");
    if (!user || user.status !== "approved") return res.status(401).json({ message: "Account is unavailable. Sign in again." });
    req.user = user;
    next();
  } catch {
    res.status(401).json({ message: "Session expired. Sign in again." });
  }
}

const allow = (...roles) => (req, res, next) => roles.includes(req.user.role)
  ? next()
  : res.status(403).json({ message: "You do not have permission for this action." });

module.exports = { authenticate, allow };
