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