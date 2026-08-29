// app.js — builds and configures the Express app.
// We keep this SEPARATE from server.js so that later (Phase 13 testing)
// a test file can import the app and make requests against it without
// actually opening a network port. "Build the app" vs "run the server"
// are two different jobs, each owning one file.

const express = require("express");

const app = express();

// --- Route: `GET /` — the original smoke test ---------------------------
// res.send() writes a string response and ends it.
app.get("/", (req, res) => {
  res.send("Hello TaskFlow!");
});

// --- Route: route params — `:id` is a named wildcard for one path segment.
// URL: GET /users/42  ->  req.params.id === "42"
// Route params are ALWAYS strings, even when they look like numbers.
app.get("/users/:id", (req, res) => {
  const userId = req.params.id;

  // A tiny realistic check: params arrive as strings, so if a caller
  // sends /users/abc, that's a bad request (400), not a crash.
  if (!/^\d+$/.test(userId)) {
    // res.status() sets the HTTP status code; chaining .json() sends a
    // JSON object. Status codes are how the client knows what happened.
    return res.status(400).json({ error: "User id must be numeric" });
  }

  res.json({ userId, message: `Hello user ${userId}` });
});

// --- Route: query strings — `?key=value&key2=value2` after the path.
// URL: GET /search?q=express&limit=5  ->  req.query.q === "express",
// req.query.limit === "5" (ALSO a string).
app.get("/search", (req, res) => {
  // ?? is the nullish-coalescing operator: "use the right side only if
  // the left side is null/undefined", so missing q becomes "".
  const q = req.query.q ?? "";
  // Query values are strings, so convert before math, then default.
  const limit = Number(req.query.limit) || 10;

  res.json({ q, limit });
});

// --- Route: /echo — glance inside `req` to SEE what arrives -------------
app.get("/echo", (req, res) => {
  res.json({
    method: req.method,                    // "GET"
    url: req.url,                          // the raw URL, query included
    "user-agent": req.get("user-agent"),   // req.get() reads a header
    ip: req.ip,                            // client IP
    host: req.get("host"),                 // dev: "localhost:5000"
  });
});

// This file doesn't listen on any port — server.js does that.
module.exports = app;