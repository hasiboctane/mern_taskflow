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