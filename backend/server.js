require("dotenv").config();
const express = require("express");
const cors = require("cors");
const path = require("path");
const db = require("./config/db");

const app = express();

// Render sits behind a proxy; this makes req.protocol "https" so upload URLs are correct
app.set("trust proxy", 1);

// Allowed frontends: CLIENT_URL (comma-separated if more than one) plus local development
const allowedOrigins = [
  ...(process.env.CLIENT_URL || "")
    .split(",")
    .map((s) => s.trim().replace(/\/$/, ""))
    .filter(Boolean),
  "http://localhost:5173",
];

app.use(
  cors({
    origin(origin, cb) {
      // Requests without an Origin (health checks, curl) are fine
      if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
      return cb(null, false);
    },
  })
);
app.use(express.json({ limit: "1mb" }));

app.get("/api/health", async (req, res, next) => {
  try {
    await db.query("SELECT 1");
    res.json({ message: "Rally API is running", db: "connected" });
  } catch (err) {
    next(err);
  }
});

app.use("/api/auth", require("./routes/auth"));
app.use("/api/users", require("./routes/users"));
app.use("/api/clubs", require("./routes/clubs"));
app.use("/api/posts", require("./routes/posts"));
app.use("/api/games", require("./routes/games"));
app.use("/api/games", require("./routes/results"));
app.use("/api/leaderboard", require("./routes/leaderboard"));
app.use("/api/messages", require("./routes/messages"));
app.use("/uploads", express.static(path.join(__dirname, "uploads")));
app.use("/api/uploads", require("./routes/uploads"));
app.use("/api/me", require("./routes/me"));
app.use("/api/chat", require("./routes/chat"));
app.use("/api/friends", require("./routes/friends"));
app.use("/api/venues", require("./routes/venues"));
app.use("/api/sports", require("./routes/sports"));
app.use("/api/reports", require("./routes/reports"));
app.use("/api/admin", require("./routes/admin"));

app.use((req, res) => res.status(404).json({ error: "Route not found" }));

app.use((err, req, res, next) => {
  // Errors thrown on purpose with HttpError(status, message)
  if (err.status) return res.status(err.status).json({ error: err.message });

  console.error("ERROR:", err);
  res.status(500).json({
    error: "Something went wrong on the server",
    detail: err.message,
  });
});

const PORT = process.env.PORT || 5000;

db.query("SELECT 1")
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Rally API running on port ${PORT}`);
      require("./jobs/reminders").startReminderJob();
    });
  })
  .catch((err) => {
    console.error("Could not connect to MySQL:", err.message);
    process.exit(1);
  });