# 06 — Validation & Error Handling

Phase 6 turns TaskFlow's error handling from scattered inline try/catch
into one centralized, consistent, documented system. Appended to
(`##` sections) as each roadmap task completes.

## 1. Centralized error-handling middleware

### The problem it solves

Before this phase, every controller translated errors itself:
`CastError → 400`, `ValidationError → 400`, catch-and-return — copy-pasted
across handlers. And some errors had NO handler at all: a malformed JSON
body made `express.json()` throw, and Express's DEFAULT error handler
answered with an HTML stack-trace page (the Phase 2 gotcha).

### The Express error-handling contract

A function with FOUR params `(err, req, res, next)` is special — Express
recognizes the 4-arg signature as an ERROR handler. When anything upstream
throws, or calls `next(err)`, execution jumps straight to it (skipping all
normal middleware/routes next in line).

It MUST be registered AFTER all routes — an error handler registered before
a route can't catch that route's errors.

### What we wrote — middleware/error-handler.js

```js
function errorStatus(err) {
  if (err.name === "CastError") return 400;
  if (err.name === "ValidationError") return 400;
  if (err.name === "MongoServerError" && err.code === 11000) return 409; // duplicate key
  if (err.type === "entity.parse.failed") return 400;                     // bad JSON body
  return 500;
}

export function errorHandler(err, req, res, next) {
  const status = errorStatus(err);
  const body = {
    success: false,
    error: { code: status, message: err.message },
  };
  if (status >= 500 && process.env.NODE_ENV !== "production") body.error.stack = err.stack;
  res.status(status).json(body);
}
```

And in app.js, LAST:
```js
app.use("/tasks", tasksRouter);
app.use(errorHandler);   // after all routes
```

### The verified win

Malformed JSON `{ nope` → **before**: HTML stack page. **After**: `400`
`{"success":false,"error":{"code":400,"message":"..."}}`. One line of
infrastructure replaced an entire class of ugly responses.

### Honesty about scope

Some controllers still translate CastError/ValidationError inline and
return the OLD `{ error: "..." }` shape. Those get removed in this
phase's box 3 (consistent error shape) and box 4 (async error wrapper) —
until then, both shapes coexist. The centralized handler is in place and
proven.

### Gotchas

- **Cleanup after** — an error handler's job is to END the response, not
  call `next()` again (that just forwards to Express's default).
- Don't log 4xx the same as 5xx — a malformed request is the client's
  fault; reserve loud logging for genuine 500s.
- The 4-arg signature is what makes it an error handler; using 3 params
  `(req, res, next)` by accident turns it into normal middleware.

**Next box:** Request validation (`express-validator` or `zod`) — append
`## 2` when done.