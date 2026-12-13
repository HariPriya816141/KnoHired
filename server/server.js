const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const cookieParser = require("cookie-parser");
const rateLimit = require("express-rate-limit");
const dotenv = require("dotenv");
dotenv.config();

const connectDB = require("./config/db");
const { configureProxyTrust } = require("./config/proxyTrust");
const { validateEmailConfiguration } = require("./services/emailService");
const authRoutes = require("./routes/authRoutes");
const knowledgeRoutes = require("./routes/knowledgeRoutes");
const aiRoutes = require("./routes/aiRoutes");
const arenaRoutes = require("./routes/arenaRoutes");
const requireAuth = require("./middleware/requireAuth");

const app = express();
configureProxyTrust(app);
const allowedOrigins = (process.env.CLIENT_URL || "http://localhost:5173")
  .split(",").map((origin) => origin.trim()).filter(Boolean);

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  throw new Error("JWT_SECRET must be configured with at least 32 characters.");
}
if (!process.env.MONGO_URI) throw new Error("MONGO_URI is required.");
validateEmailConfiguration();

app.disable("x-powered-by");
app.use(helmet());
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error("Origin is not allowed by CORS."));
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
}));
app.use(express.json({ limit: "100kb" }));
app.use(cookieParser());
app.use("/api", (req, res, next) => {
  const isMutation = !["GET", "HEAD", "OPTIONS"].includes(req.method);
  const origin = req.get("origin");
  if (isMutation && (!origin || !allowedOrigins.includes(origin))) {
    return res.status(403).json({ success: false, message: "Request origin is not allowed." });
  }
  next();
});
app.use("/api", rateLimit({ windowMs: 15 * 60 * 1000, limit: 300, standardHeaders: "draft-8", legacyHeaders: false }));

app.get("/api/health", (req, res) => res.json({ success: true, message: "KnoHired API is running." }));
app.use("/api/auth", authRoutes);
app.use("/api/knowledge", requireAuth, knowledgeRoutes);
app.use("/api", requireAuth, aiRoutes);
app.use("/api", requireAuth, arenaRoutes);

app.use((error, req, res, next) => {
  if (error.message === "Origin is not allowed by CORS.") return res.status(403).json({ success: false, message: "Request origin is not allowed." });
  console.error("Unhandled server error:", error?.name || "unknown error");
  return res.status(500).json({ success: false, message: "An unexpected server error occurred." });
});

const PORT = process.env.PORT || 5000;
connectDB().then(() => {
  app.listen(PORT, () => console.log(`KnoHired API listening on port ${PORT}`));
});
