// app.js — builds and configures the Express app.
// We keep this SEPARATE from server.js so that later (Phase 13 testing)
// a test file can import the app and make requests against it without
// actually opening a network port. "Build the app" vs "run the server"
// are two different jobs, each owning one file.

import express from "express";
// --- Production-shaped middleware (Phase 12) ----------------------------
// helmet: sets ~12 security response headers in one call (Content-Security-
// Policy, X-Content-Type-Options, ...). cors: lets the future React frontend
// (a DIFFERENT origin) call this API — browsers block cross-origin requests
// unless the server opts in. morgan: standard request logging (replaces our
// hand-rolled requestLogger). express-rate-limit: blocks abuse.
import helmet from "helmet";
import cors from "cors";
import morgan from "morgan";
import { apiLimiter, corsOptions } from "./config/rates.js";
import tasksRouter from "./routes/tasks.js";
import authRouter from "./routes/auth.js";
import usersRouter from "./routes/users.js";
import projectsRouter from "./routes/projects.js";
import { errorHandler } from "./middleware/error-handler.js";

const app = express();

// --- Order: helmet -> cors -> logging -> body-parse -> limits -> routes -----
// Helmet first (nothing should respond before security headers exist).
app.use(helmet());

// CORS: environment-driven origin allow-list from config/rates.js.
app.use(cors(corsOptions));

// Logging format switches by NODE_ENV (dev = concise/colored; prod = combined
// Apache-style with more detail). This replaces the hand-rolled requestLogger
// from the middleware lesson.
app.use(morgan(process.env.NODE_ENV === "production" ? "combined" : "dev"));

// --- Built-in middleware: parse JSON request bodies -------------------------
// express.json() replaces the manual req.on("data")/req.on("end") body reader
// we wrote by hand in the routing item. It reads the request stream, parses
// the JSON (when Content-Type: application/json), and puts the result on
// req.body. Registered BEFORE routes — order matters (middleware lesson).
app.use(express.json());

// --- Rate limiting: the API's abuse shield (Phase 12) ------------------------
// Applied right after body parsing, so ALL routes are covered by the general
// limiter. The auth routes additionally carry a STRICTER limiter (brute-force
// login protection) applied inside routes/auth.js — see config/rates.js.
app.use(apiLimiter);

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
    // Same consistent error shape as the centralized error handler.
    return res
      .status(400)
      .json({ success: false, error: { code: 400, message: "User id must be numeric" } });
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

// --- Task routes: mounted router (all DB-backed via controllers) -----------
// The tasks router owns ALL /tasks paths now — create, list, and single-read
// are DB-backed. The Phase 2 in-memory tasks[] array is gone for good.
app.use("/tasks", tasksRouter);

// --- Auth routes: mounted router -------------------------------------------
// POST /auth/register and /auth/login live here. These endpoints are
// public by design — you can't be logged in BEFORE you have an account.
app.use("/auth", authRouter);

// --- User routes: mounted router (admin-only resource) ----------------------
// GET /users is guarded INSIDE the router: protect -> authorize("admin").
app.use("/users", usersRouter);

// --- Project routes: mounted router (nested task routes, Phase 10) ----------
// /projects/:projectId/tasks — the URL ITSELF expresses that tasks belong to
// a project, instead of the body naming one (the flat /tasks way).
app.use("/projects", projectsRouter);

// --- 404 catch-all for unmatched routes — same JSON shape, not HTML ----------
// When no route matches, this middleware answers. Without it, Express's
// DEFAULT 404 handler would send an HTML "Cannot GET /xyz" page — breaking
// the "consistent API error shape" rule.
app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: {
      code: 404,
      message: `Route not found: ${req.method} ${req.originalUrl}`,
    },
  });
});

// --- Error-handling middleware — MUST be registered LAST ------------------
// Any error thrown upstream (or passed to next(err)) lands here. It has the
// special 4-arg signature (err, req, res, next); registering it AFTER the
// routes is an Express requirement — before routes, it never gets errors.
app.use(errorHandler);

// This file doesn't listen on any port — server.js does that.
export default app;