// server.js — the entry point. Both the "main" field and the "dev"
// script in package.json point here. Its only job: load env vars,
// build the app (from app.js), connect to the database, then listen.

// Loads .env into process.env. Without a .env file it does nothing and
// the app still runs on the default PORT below — no crash.
// { quiet: true } stops dotenv v17 from printing its own banner/tips.
require("dotenv").config({ quiet: true });

const app = require("./app");
const { connectDB, disconnectDB } = require("./config/db");

// process.env.PORT || 5000 -> use .env's PORT when present, else 5000.
const PORT = process.env.PORT || 5000;

// Connect to MongoDB FIRST, then start listening. If the DB is down, a
// server that starts anyway would answer every request with a 500 a
// moment later — better to fail loudly at boot than quietly at runtime.
(async () => {
  try {
    await connectDB();

    // app.listen starts the HTTP server. The callback runs once the port
    // is open so we know the server is actually ready.
    const server = app.listen(PORT, () => {
      console.log(
        `Server running in ${process.env.NODE_ENV || "development"} mode on port ${PORT}`
      );
    });

    // --- graceful shutdown on Ctrl+C / SIGTERM -------------------------
    // When the process gets the signal, stop accepting new connections
    // and close the DB so we don't lose in-flight writes.
    const shutdown = async (signal) => {
      console.log(`\n${signal} received — shutting down...`);
      server.close(async () => {
        await disconnectDB();
        process.exit(0);
      });
    };
    process.on("SIGINT", () => shutdown("SIGINT"));
    process.on("SIGTERM", () => shutdown("SIGTERM"));
  } catch (err) {
    // connectDB() already logs + retries + exits on its own, so this
    // catch is a safety net for anything unexpected.
    console.error(`Startup failed: ${err.message}`);
    process.exit(1);
  }
})();