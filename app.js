// app.js — builds and configures the Express app.
// We keep this SEPARATE from server.js so that later (Phase 13 testing)
// a test file can import the app and make requests against it without
// actually opening a network port. "Build the app" vs "run the server"
// are two different jobs, each owning one file.

const express = require("express");

const app = express();

// Module-level counter shared by the requestCounter middleware below.
// Like the tasks array, it lives in RAM — resets on server restart.
let count = 0;

// --- Middleware: requestLogger — runs on EVERY request ----------------------
// Middleware = a function with (req, res, next). It does its work, then MUST
// either end the response (req/res) OR call next() to pass control along the
// chain to the next middleware/route. Called in the order it's registered.
const requestLogger = (req, res, next) => {
  console.log(`${new Date().toISOString()} ${req.method} ${req.url}`);
  next(); // hand control to whatever comes next
};

// app.use(handler) registers middleware for EVERY request, regardless of
// path or method — unlike app.get/app.post which match specific routes.
// ORDER MATTERS: this must be registered BEFORE routes so it runs first.
app.use(requestLogger);

// --- Middleware: requestCounter — count every incoming request -------------
const requestCounter = (req, res, next) => {
  // res.locals is a per-request object for passing data down the chain;
  // the route handler reads it after us. (res.locals survives to the reply,
  // so a framework later could auto-send it as response metadata.)
  res.locals.requestCount = ++count;
  next();
};
app.use(requestCounter);

// --- Route: GET /stats — read the counter to PROVE middleware ran ----------
// This route reads what the counter middleware attached to res.locals.
app.get("/stats", (req, res) => {
  res.json({ totalRequests: res.locals.requestCount });
});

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

// --- In-memory store (no database yet) -----------------------------------
// This array is the stand-in for MongoDB until Phase 4. It lives in RAM:
// it survives across requests while the process is running, but it resets
// to empty every time the server restarts — exactly the problem a real
// database (Phase 3/4) solves.
const tasks = [];
let nextId = 1;

// --- Route: GET /tasks — list everything in the store --------------------
app.get("/tasks", (req, res) => {
  res.json({ count: tasks.length, tasks });
});

// --- Route: GET /tasks/:id — find one task -------------------------------
app.get("/tasks/:id", (req, res) => {
  const id = Number(req.params.id);

  // tasks.find returns undefined when nothing matches.
  const task = tasks.find((t) => t.id === id);
  if (!task) {
    // 404 Not Found — the resource doesn't exist.
    return res.status(404).json({ error: `Task ${id} not found` });
  }

  res.json(task);
});

// --- Route: POST /tasks — create a task ----------------------------------
// First POST route. The big difference from GET: the data you care about
// arrives in the REQUEST BODY, not the URL.
//
// NOTE: we haven't added express.json() yet (it's a later roadmap item),
// so req.body is undefined right now. To make POST work today we read the
// raw request stream by hand — the exact idea express.json() automates.
app.post("/tasks", (req, res) => {
  let rawBody = "";

  // req is a readable stream. The 'data' event fires with each chunk as it
  // arrives; the 'end' event fires once the whole body has been received.
  req.on("data", (chunk) => {
    rawBody += chunk;
  });

  req.on("end", () => {
    let data;
    try {
      // An empty body would make JSON.parse throw, so default to {}.
      data = JSON.parse(rawBody || "{}");
    } catch (err) {
      // Malformed JSON -> 400 Bad Request: the client's fault, not ours.
      return res.status(400).json({ error: "Request body must be valid JSON" });
    }

    // Minimal validation before anything touches the store.
    if (!data.title || typeof data.title !== "string") {
      return res
        .status(400)
        .json({ error: "title (string) is required" });
    }

    const task = { id: nextId++, title: data.title, done: false };
    tasks.push(task);

    // 201 Created is the correct status for a successful POST — the
    // resource was made, and we send it back so the client has the id.
    res.status(201).json(task);
  });
});

// This file doesn't listen on any port — server.js does that.
module.exports = app;