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

## 2. Request validation with express-validator

### Why validate before the controller

Before this task, a bad body reached the controller and was rejected lazily by
Mongoose at `Task.create()` — after routing, one error at a time. Request
validation flips this: middleware runs FIRST, checks every field/param against
declared rules, and short-circuits a bad request with a clean 400 listing
EVERY problem at once. Controllers can then trust their inputs.

### The pattern (declarative chains + one runner)

```js
// middleware/validate.js
export const validateCreateTask = [
  body("title").isString().withMessage("title must be a string")
               .trim().notEmpty().withMessage("title is required"),
  body("project").isMongoId().withMessage("project must be a valid ObjectId"),
  body("status").optional()
    .isIn(["todo", "in-progress", "done"])
    .withMessage("status must be one of: todo, in-progress, done"),
  // ...
];

export function handleValidationErrors(req, res, next) {
  const errors = validationResult(req);          // collected from the chains
  if (errors.isEmpty()) return next();           // all good -> controller
  const err = new Error(errors.array()[0].msg);  // headline = first failure
  err.status = 400;
  err.validationErrors = errors.array();         // ALL field errors
  return next(err);                              // -> centralized error handler
}
```

Routes mount the chain, then the runner, then the controller:
```js
router.post("/", validateCreateTask, handleValidationErrors, createTask);
```

### Every field error, one response

The empty-body POST `{}` returned a single 400 with `fields` listing BOTH
`title` errors AND the missing `project` — the client fixes everything in one
round trip, instead of one nagging error at a time.

### Our error shape now includes fields

```json
{ "success": false, "error": { "code": 400, "message": "...",
  "fields": [ { "field": "title", "message": "..." } ] } }
```

- `message` = first failure (headline)
- `fields` = every { field, message } pair (full detail)

### Why express-validator over zod

We chose `express-validator` because it's PURPOSE-BUILT for Express routes —
chains ARE middleware, so they slot into the route array you already know,
with no extra bridge. (zod is a generic schema library — powerful, but needs
extra glue to turn parse failures into Express responses.) Both are valid;
this one matches the codebase's middleware-first shape.

### Gotchas

- `.optional()` treats only missing/`undefined` as passed; an empty string
  still runs the rules. `{ values: "null" }` also allows explicit `null`
  (needed for our `assignee`/`dueDate` model defaults that accept null).
- Forgetting `handleValidationErrors` after the chain = the 400 never fires,
  and the ORIGINAL (unvalidated) input hits your controller.
- A validation error is a CLIENT 400, not a `next(err)` crash — unless you
  forget the `handleValidationErrors` middleware or `.optional()` rules.

**Next box:** Consistent API error response shape — append `## 3` when done.

## 3. Consistent API error response shape — one shape to rule them all

### The problem: two shapes coexisting

Before this task, errors answered in one of TWO shapes depending on who
caught them:
- The centralized error handler → `{ success:false, error:{ code, message } }`
- Controllers' inline early-returns → bare `{ error: "..." }`

A "task not found" produced `{ error: ... }` while an unhandled error
produced `{ success:false, error:{...} }`. Clients (and the frontend later)
had to handle both.

### The fix: ApiError + throw (never format inline)

```js
// middleware/error-handler.js
export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}
```

Controllers now THROW the answer (`throw new ApiError(404, "Task X not found")`)
and let the ONE centralized handler format it. We deleted every
`res.status(4xx).json({ error: ... })` in the controller — a grep confirms
zero remain. Mongoose `ValidationError`/`CastError` even get thrown raw and
the handler maps their `err.name` → 400.

### Bonus: unknown routes now answer in the same shape

Express's default 404 handler sends HTML ("Cannot GET /nope"). We added a
catch-all 404 middleware BEFORE the error handler that answers the standard
JSON shape — so even a misspelled URL follows the convention.

### The verified contract — every failure answers this way:

```json
{ "success": false, "error": { "code": <status>, "message": "...",
  "fields": [ { "field": "title", "message": "..." } ] /* only for 400 validation */ } }
```

All tested live: validation 400 (with fields), unknown route 404,
missing-task 404 (via ApiError), bad id 400, malformed JSON 400, and the
old `/users/:id` smoke route — all `application/json`, all one shape.

### Gotchas

- `ApiError` MUST be thrown from async handlers and let Express 5 forward it
  — never caught-and-formatted inline (that's what recreates two shapes).
- The 404 catch-all must sit BEFORE the error handler (error handler is the
  registered-last one); order is: routes → 404 → error handler.
- Grep for `.json({ error` before committing — a new inline error response
  is a regression bug, not a code-smell, once this contract is established.

**Next box:** Async error wrapper — append `## 4` when done.

## 4. Async error wrapper — zero try/catch in controllers

### The hidden version difference

Express 5 automatically forwards a throw from an async handler to the error
middleware. Express 4 did NOT — an uncaught rejection in an async route
would crash the process. Since our controllers now THROW `ApiError` by
design (task 3), that dependency on Express's auto-forwarding is worth
making explicit.

### What we wrote — middleware/async-handler.js

```js
export function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next); // any throw -> next(err)
  };
}
```

Every handler in the controller became:

```js
export const createTask = asyncHandler(async (req, res) => {
  const task = await Task.create({ ... });
  res.status(201).json(task);
  // NO try/catch — a failure rejects the promise, asyncHandler sends it to
  // the centralized error handler.
});
```

### The result

All five handlers are now pure `async (req, res) =>` with ZERO try/catch —
the helper owns error forwarding. Works identically on Express 5 today and
would keep working on Express 4 or dotted-version without behavior change.
The `handleWithTask` helper keeps the ONE tiny try/catch for the
low-level `CastError → 400` translation (a Mongoose detail, not a handler
concern).

### Gotchas

- Wrapping is transitive: `asyncHandler(fn)` returns a normal middleware —
  chain it: `router.get("/", validateTaskId, handleValidationErrors, getTask)`.
- Don't wrap middleware that already handles its own errors (double-wrapping
  a wrapper is harmless but pointless).
- If you ever see an async handler WITHOUT the wrapper, that's a latent
  Express-4-crash. The wrapper is the "always safe" convention.

**Phase 6 complete! 🎉 Next phase:** Phase 7 — Authentication 🔐 (bcrypt
password hashing, register/login, JWT issuing, protect middleware).