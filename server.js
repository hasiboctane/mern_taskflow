// server.js — the entry point. Both the "main" field and the "dev"
// script in package.json point here. Its only job: load env vars,
// build the app (from app.js), then start listening on a port.

// Loads .env into process.env. Without a .env file it does nothing and
// the app still runs on the default PORT below — no crash.
// { quiet: true } stops dotenv v17 from printing its own banner/tips.
require("dotenv").config({ quiet: true });

const app = require("./app");

// process.env.PORT || 5000 -> use .env's PORT when present, else 5000.
const PORT = process.env.PORT || 5000;

// app.listen starts the HTTP server. The callback runs once the port
// is open so we know the server is actually ready.
app.listen(PORT, () => {
  console.log(
    `Server running in ${process.env.NODE_ENV || "development"} mode on port ${PORT}`
  );
});