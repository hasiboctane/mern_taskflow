# 05 — Basic CRUD (Tasks)

Phase 5 migrates the in-memory task routes to real MongoDB persistence
via the `Task` model, in the standard routes/ → controllers/ layout.
Appended to (`##` sections) as each roadmap task completes.

## 1. POST /tasks — DB-backed create, first router + controller

### What we did

Replaced the Phase 2 in-memory `POST /tasks` with one that writes to
MongoDB through the `Task` Mongoose model — and introduced the project's
first `routes/` + `controllers/` separation.

`routes/tasks.js`:
```js
import { Router } from "express";
import { createTask } from "../controllers/task-controller.js";
const router = Router();
router.post("/", createTask);   // path is relative to the mount point
export default router;
```
`app.js` mounts it: `app.use("/tasks", tasksRouter);` — so `POST /` here
becomes `POST /tasks` at the app level.

`controllers/task-controller.js`:
```js
export async function createTask(req, res) {
  const { title, description, project, ... } = req.body ?? {};
  const task = await Task.create({ ... });
  res.status(201).json(task);
}
```

### Why controller/route separation

The router answers WHERE (which URL leads here); the controller answers
WHAT (what does "create" actually do). Routes stay thin, business logic
lives in controllers, and testing a route becomes trivial later.

### The schema did the validation

We removed our hand-written `if (!title) return 400` — the Phase 4
`Task` schema enforces required/enum/etc., and Mongoose throws a single
`ValidationError` on failure. We translate that to a 400. Phase 6 will
centralize even this.

### Express 5 bonus

Because Express 5 auto-forwards real errors from async handlers to the
error middleware, the controller only wrangles the "expected" 400 case
and just `throw`s the rest.

### Gotchas

- A router path is RELATIVE to its mount: `app.use("/tasks", router)`
  + `router.post("/")` = `POST /tasks`.
- `Task.create()` can throw — wrap in try/catch (stopgap) or let the
  error middleware handle it (Phase 6).
- The in-memory `GET /tasks` reads still exist side-by-side for ONE
  roadmap box; they're scheduled for deletion.

**Next box:** `GET /tasks` / `GET /tasks/:id` — migrating the reads to
MongoDB (append `## 2` when done).

## 2. GET /tasks and GET /tasks/:id — reading from MongoDB

### Task.find() and Task.findById()

Reads became DB-backed through two Mongoose query methods on the model:

```js
// list — EVERY document in the tasks collection
const tasks = await Task.find();
res.json({ count: tasks.length, tasks });

// single — ONE document by _id, or null if none match
const task = await Task.findById(id);
if (!task) return res.status(404).json({ error: `Task ${id} not found` });
```

`find()` with no args returns an array. `findById()` returns either the
document or `null` — never "throws" for a missing id.

### Two DIFFERENT id failures (CastError vs not-found)

This is the key gotcha of this task:

- `GET /tasks/abc` — `abc` isn't a 24-char Mongo ObjectId, so Mongoose can't
  even cast the param. It THROWS a **CastError**. We translate that to
  `400 Invalid task id`.
- `GET /tasks/507f1f77...999` — valid ObjectId format, but no such doc.
  `findById` returns `null`, so we answer `404 Not Found`.

Same URL shape, two totally different client errors (400 vs 404) —
distinguishing them is part of a clean API.

### The in-memory store is gone

This task deleted the last of the Phase 2 `tasks[]`/`nextId` array and its
temporary GET routes. The router now owns ALL `/tasks` paths and they're all
DB-backed. (Including a dogfooding reminder: our temp test under ESM needs
`import`, not `require`.)

### Getchas

- A `CastError` is thrown, not returned — you must catch it; an in-scope try
  block and `err.name === "CastError"` is the standard check.
- `findById` with a `"507f..."` **string** works (Mongoose casts), but never
  hand-validate ObjectId format yourself — use `mongoose.isValidObjectId()` or
  rely on catching the CastError.
- `find()` returns a Mongoose result (array-like) — for an API you usually
  send `.json({ count: tasks.length, tasks })` or map to plain objects.

**Next box:** `PUT /tasks/:id` / `PATCH /tasks/:id` — updating (append `## 3`
when done).

## 3. PUT/PATCH /tasks/:id — updating a task

### PUT vs PATCH semantics

- `PUT` — "replace the whole resource." The client sends the complete task
  (all fields).
- `PATCH` — "merge just these fields." The client sends only what changed.

In practice both hit the same Mongoose call, which applies whatever fields
are present — so one handler serves both.

### The Mongoose call that matters

```js
const task = await Task.findByIdAndUpdate(id, updateData, {
  returnDocument: "after", // return the UPDATED doc (was `new: true` in older Mongoose)
  runValidators: true,      // enforce schema rules on the update!
});
```

### Two traps that bit us

1. **`runValidators: true`** — By default, `findByIdAndUpdate` does NOT run
   the schema's `required`/`enum`/etc. validators. Without this option, a
   PATCH setting `status: "backlog"` would silently succeed. With it, we
   get a `ValidationError` → clean 400.

2. **`returnDocument: "after"`** — Mongoose 9 deprecated `new: true` (it was
   removed in the docs) in favor of this newer spelling. Same effect: tell
   Mongoose to hand back the document AFTER the update, not the stale one.

(Same `CastError → 400` / not-found → `404` handling as GET — reused.)

### Gotchas

- Don't forget `runValidators` — it's the #1 cause of "my PATCH ignored my schema".
- On a full PUT you may want to *reject* unknown fields or force complete
  docs — our simple version happily merges, so document that for your API.
- Always return the updated doc (`.json(task)`) so clients don't have to
  re-fetch.

**Next box:** `DELETE /tasks/:id` — deleting a task (append `## 4` when done).

## 4. DELETE /tasks/:id — deleting a task

### findByIdAndDelete

```js
const task = await Task.findByIdAndDelete(id);
if (!task) return res.status(404).json({ error: `Task ${id} not found` });
res.json({ message: `Task ${id} deleted`, task });
```

Deletes the doc AND returns the deleted document (or `null`). We echo the
deleted doc back so the client sees exactly what got removed.

### Hard delete vs soft delete

- **Hard delete** (what we did) — the document is physically removed.
  Simple, keeps collections small, right for ephemeral tasks.
- **Soft delete** — set a `deletedAt`/`isDeleted` flag instead of removing,
  and filter it out of queries. Use when you need audit history / restore.

### Status code choice: 200 + payload vs 204

- We return `200` + `{ message, task }` — lets you see what was removed
  (great for debugging/learning).
- Many APIs return `204 No Content` (empty) — that's the "I deleted it,
  nothing to show" convention. Both are correct; pick one and document it.

### Gotchas

- `findByIdAndDelete` with a missing id returns `null` (that's your 404);
  a malformed id throws a `CastError` (that's your 400) — same split as GET.
- If you later add soft-delete, remember every `find`/`findOne` query must
  add the `{ deletedAt: null }` filter — it's easy to forget one.

**Next box:** Controller/route separation — the wrap-up that formalizes the
layout we've already been using (append `## 5` when done).

## 5. Controller/route separation — the wrap-up

### What this task actually was

The create/read/update/delete routes were ALREADY split across
`routes/tasks.js` (URLs) and `controllers/task-controller.js` (logic) from
the very first CRUD box. This final box formalizes the pattern and removes
the repetition the four handlers had accumulated.

The big win: a shared helper extracted the identical
"bad id → 400, missing → 404, CastError → 400" logic that was copy-pasted
into get/update/delete:

```js
async function handleWithTask(req, res, queryFn, respondFn) {
  const { id } = req.params;
  if (!isValidObjectId(id)) return sendInvalidId(res, id);
  try {
    const task = await queryFn(id);
    if (!task) return res.status(404).json({ error: `Task ${id} not found` });
    respondFn(task);
  } catch (err) {
    if (err.name === "CastError") return sendInvalidId(res, id);
    if (err.name === "ValidationError") return res.status(400).json({ error: err.message });
    throw err;
  }
}
```

Each handler became a one-liner: provide the DB query + the success reply,
the helper owns the error translation. This is a small taste of what
Phase 6's centralized error middleware will take even further.

### The architecture (TaskFlow's shape today)

```
app.js                      -> builds app, mounts routers
routes/tasks.js             -> URL -> handler mapping only
controllers/task-controller.js -> business logic + shared id/error helpers
models/index.js             -> Mongoose models
```

### Gotchas

- Helpers that take `queryFn`/`respondFn` callbacks are powerful but can
  obscure flow vs a plain `if` chain. The win is real (no duplication) —
  just keep the helper's contract one-line documented.
- `isValidObjectId` here is a regex; Mongoose also ships
  `mongoose.isValidObjectId()`. Regex + 24-hex is stricter; either is fine
  as long as it's in ONE place.
- This refactor is safe because it changed no behavior — always re-run the
  full CRUD smoke test after extracting helpers.

**Phase 5 complete! 🎉 Next phase:** Phase 6 — Validation & Error Handling
(centralized error middleware, request validation, consistent error shape).