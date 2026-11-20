require("dotenv").config();
const http = require("http");
const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const helmet = require("helmet");
const path = require("path");
const jwt = require("jsonwebtoken");
const { Server } = require("socket.io");
const User = require("./models/User");

for (const key of ["MONGO_URI", "JWT_SECRET"]) {
  if (!process.env[key]) throw new Error(`${key} is required. Copy .env.example to .env and set it locally.`);
}
if (process.env.JWT_SECRET.length < 32) throw new Error("JWT_SECRET must contain at least 32 characters.");

const app = express();
const server = http.createServer(app);
const defaultOrigins = [process.env.RENDER_EXTERNAL_URL, "http://127.0.0.1:5175", "http://localhost:5175"].filter(Boolean);
const origins = (process.env.CLIENT_ORIGINS || defaultOrigins.join(",")).split(",").map((item) => item.trim()).filter(Boolean);
const io = new Server(server, { cors: { origin: origins, credentials: true } });
app.set("io", io);
app.use(helmet({ contentSecurityPolicy: { directives: {
  ...helmet.contentSecurityPolicy.getDefaultDirectives(),
  "style-src": ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
  "font-src": ["'self'", "https://fonts.gstatic.com", "data:"],
  "connect-src": ["'self'", "wss:"],
} } }));
app.use(cors({ origin: origins, credentials: true }));
app.use(express.json({ limit: "1mb" }));

app.get("/health", (_req, res) => res.json({ ok: true, app: "JSS Workplace API", database: mongoose.connection.readyState === 1 ? "connected" : "disconnected" }));
app.use("/api/auth", require("./routes/auth"));
app.use("/api/admin", require("./routes/admin"));
app.use("/api/tasks", require("./routes/tasks"));
app.use("/api/notifications", require("./routes/notifications"));
app.use("/api/assistant", require("./routes/assistant"));
if (process.env.NODE_ENV === "production") {
  const webBuild = path.resolve(__dirname, "../../frontend/dist");
  app.use(express.static(webBuild, { maxAge: "1h", index: "index.html" }));
  app.get(/^\/(?!api(?:\/|$)|health$).*/, (_req, res, next) => {
    res.sendFile(path.join(webBuild, "index.html"), (error) => { if (error) next(error); });
  });
}
app.use((error, _req, res, _next) => {
  if (error.code === 11000) return res.status(409).json({ message: "That account already exists." });
  if (error.name === "ValidationError") return res.status(400).json({ message: "Some information is invalid. Check the form and try again." });
  console.error("API error:", error.message);
  res.status(500).json({ message: "The server could not complete that request." });
});

io.use(async (socket, next) => {
  try {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error("Sign in required"));
    const claims = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(claims.sub).select("role department status");
    if (!user || user.status !== "approved") return next(new Error("Account approval required"));
    socket.user = { id: user._id.toString(), role: user.role, department: user.department };
    next();
  } catch { next(new Error("Session expired")); }
});
io.on("connection", (socket) => {
  socket.join(`user:${socket.user.id}`);
  socket.on("department:join", (department, acknowledge = () => {}) => {
    const respond = typeof acknowledge === "function" ? acknowledge : () => {};
    const allowed = ["BCA", "BSc", "MCA"].includes(department)
      && (socket.user.role === "admin" || socket.user.department === department);
    if (!allowed) return respond({ ok: false, message: "Department access denied." });
    // Task data uses per-user rooms. Admins also receive department-wide task
    // updates; approved managers receive roster-change notices for their department.
    if (socket.user.role === "admin") socket.join(`admin:${department}`);
    if (socket.user.role === "hod" && socket.user.department === department) socket.join(`hod:${department}`);
    if (["admin", "faculty", "hod"].includes(socket.user.role)) socket.join(`managers:${department}`);
    respond({ ok: true });
  });
});

const port = Number(process.env.PORT || 5050);
mongoose.connect(process.env.MONGO_URI)
  .then(() => server.listen(port, "0.0.0.0", () => console.log(`JSS Workplace API listening on port ${port}`)))
  .catch((error) => { console.error("MongoDB connection failed:", error.message); process.exit(1); });
