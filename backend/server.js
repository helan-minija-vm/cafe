require("dotenv").config();

const express = require("express");
const cors = require("cors");
const connectToDatabase = require("./config/db");
const authRoutes = require("./routes/auth");
const menuRoutes = require("./routes/menu");
const orderRoutes = require("./routes/orders");

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  throw new Error("Set JWT_SECRET in backend/.env to a random string of at least 32 characters.");
}

const app = express();
const port = Number(process.env.PORT) || 5000;
const allowedOrigins = new Set([
  "http://localhost:5500",
  "http://127.0.0.1:5500",
  ...(process.env.CLIENT_ORIGINS || "")
    .split(",")
    .map(function (origin) { return origin.trim(); })
    .filter(Boolean)
]);

app.use(cors({
  origin: function (origin, callback) {
    // Tools without an Origin header, such as curl, are not browser CORS requests.
    if (!origin || allowedOrigins.has(origin)) return callback(null, true);
    return callback(new Error("Origin is not allowed by CORS: " + origin));
  }
}));
app.use(express.json({ limit: "100kb" }));

app.get("/api/health", function (req, res) {
  res.json({ status: "ok", database: "connected" });
});
app.use("/api/auth", authRoutes);
app.use("/api/menu", menuRoutes);
app.use("/api/orders", orderRoutes);

app.use(function (req, res) {
  res.status(404).json({ message: "API route not found." });
});

app.use(function (error, req, res, next) {
  console.error(error);
  if (res.headersSent) return next(error);
  if (error.code === 11000) {
    return res.status(409).json({ message: "That email address is already registered." });
  }
  if (error.name === "ValidationError" || error.name === "CastError") {
    return res.status(400).json({ message: error.message });
  }
  if (error.message && error.message.startsWith("Origin is not allowed by CORS:")) {
    return res.status(403).json({
      message: error.message + " Add the exact Live Server origin to CLIENT_ORIGINS in backend/.env."
    });
  }
  return res.status(500).json({ message: "The server could not complete the request." });
});

async function startServer() {
  try {
    await connectToDatabase();
    app.listen(port, function () {
      console.log("Brew Haven API is running at http://localhost:" + port);
    });
  } catch (error) {
    console.error("Could not start the API:", error.message);
    process.exitCode = 1;
  }
}

startServer();
