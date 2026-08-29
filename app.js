// app.js — builds and configures the Express app.
// We keep this SEPARATE from server.js so that later (Phase 13 testing)
// a test file can import the app and make requests against it without
// actually opening a network port. "Build the app" vs "run the server"
// are two different jobs, each owning one file.

const express = require("express");

const app = express();

// --- smoke-test route (the full routing lesson comes in the next item) ---
// First argument: the URL path. Second: a handler that receives the
// request (req) and response (res). res.send() sends a string back.
app.get("/", (req, res) => {
  res.send("Hello TaskFlow!");
});

// This file doesn't listen on any port — server.js does that.
module.exports = app;