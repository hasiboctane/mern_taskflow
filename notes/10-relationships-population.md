# 10 — Relationships & Population

How Mongoose documents reference each other, how `.populate()` swaps
an `_id` for the full document, and how parent-child resources map to
nested REST routes.

## 1. Nested resource routes (`/projects/:id/tasks`)

**The concept.** REST expresses parent-child relationships in the URL:
`/projects/ABC/tasks` reads as "the tasks of project ABC". The parent
id travels in the path (`req.params.projectId`), so the child no longer
needs to carry its parent in the request body.

**Why TaskFlow needed it.** The flat `POST /tasks` made the client name
the target project in the body — which means the client *could lie*
about it (send a project it doesn't belong to, or spoof the field).
With the nested route, the project comes from the URL, and our
membership gate checks that URL project before anything happens.

**The code** (from `controllers/project-controller.js`):

```js
export const createProjectTask = asyncHandler(async (req, res) => {
  const project = await Project.findById(req.params.projectId);
  // 404 (not 403) — existence privacy: outsiders can't even
  // confirm the project exists
  if (!project) throw new ApiError(404, "Project not found");

  const isMember =
    String(project.owner) === String(req.user._id) ||
    project.members.some((m) => String(m) === String(req.user._id)) ||
    req.user.role === "admin";
  if (!isMember) throw new ApiError(404, "Project not found");

  // URL WINS over body — a client-supplied project field is ignored
  const task = await Task.create({
    ...pickTaskFields(req.body),
    project: project._id,
    createdBy: req.user._id,
  });
  res.status(201).json({ success: true, data: { task } });
});
```

**Refactor that made it cheap:** the filter/sort/pagination/search
machinery from Phase 9 was extracted into `queryTaskPage(baseClauses,
req)` in the task controller. Both the flat `GET /tasks` and the nested
list call the same function — one behavior, one implementation, and the
nested route got search/sort/pagination for free.

**Gotchas:**
- Still return **404 for non-members** (existence privacy), same as
  Phase 8's task gate — a 403 would leak that the project exists.
- **URL beats body**: if the body also says `project: <other-id>`,
  ignore it. Deriving identity from the URL, not client input, is the
  same principle as `createdBy: req.user._id`.
- Validate `:projectId` as an ObjectId *before* querying, or a garbage
  id becomes a CastError instead of a clean 400.

## 2. `.populate()` — swapping stored `_id`s for real documents

Covers: `.populate()` on find/create/update/delete, the **whitelist of
populated fields**, populating AGGREGATION results, and the two populate
traps (the "[object Object]" comparison bug and a missing options object).

### The problem it solves

Refs store `_id`s, so every response showed `"assignee": "65f..."` — the
frontend would need a second lookup per task to render a name. `.populate()`
tells Mongoose to swap those ids for the actual documents in the SAME query
flow. Responses become self-sufficient: `"assignee": { "name": "...", "email": "..." }`.

### The shared options constant (task-controller.js)

```js
const TASK_POPULATE = [
  { path: "assignee", select: "name email" },
  { path: "createdBy", select: "name email" },
];
```

- Field WHITELIST (`select: "name email"`), never a blocklist — a new
  sensitive field can't leak by accident.
- `project` is deliberately NOT populated: responses already carry the
  project id, and hydrating it on every list item bloats them.
- Applied everywhere a task is returned: `find().populate(...)`,
  `await task.populate(TASK_POPULATE)` (create), `updated.populate(...)`
  (update), `task.populate(...)` (delete echo), and the list engine.

### Populating AGGREGATION results (the tricky branch)

The priority sort runs `Task.aggregate(...)` — results are PLAIN objects,
and chained `.populate()` doesn't exist on them. Mongoose's STATIC populate
hydrates even plain objects:

```js
tasks = ranked.map(({ __rank, ...t }) => t);
tasks = await Task.populate(tasks, TASK_POPULATE); // static form
```

### Populating project owner + members (GET /projects/:id)

```js
const PROJECT_POPULATE = [
  { path: "owner", select: "name email" },
  { path: "members", select: "name email" },
];
const project = await Project.findById(id).populate(PROJECT_POPULATE);
```

### Gotchas (both bit us this task)

1. **Gate BEFORE populate.** Comparing a populated owner with
   `String(project.owner)` yields `"[object Object]"` → the legitimate
   owner gets 404! Gate on the RAW doc (bare ObjectIds), then re-fetch
   the hydrated version for the response.
2. **A missing populate options constant = 500 at request time.** One
   reference to `PROJECT_POPULATE` shipped without its definition (a
   parallel edit silently failed) — Node only complains when the route
   is hit. A request-time test catches what a syntax check can't.
3. Populate = extra queries per request (one per ref). Fine here; batch
   or trim populated paths if lists grow.

**Next:** Cascading behavior — deleting a project and its tasks.

## 3. Cascading behavior (deleting a project and its tasks)

**The problem.** A project's tasks live in their own collection, keyed only
by a `project` ref. Deleting just the project would ORPHAN every task —
documents pointing at nothing (we actually saw real orphans earlier from
test debris). "Cascade delete" preserves referential integrity: removing a
project also removes its tasks.

**The code** (from `controllers/project-controller.js`):

```js
export const deleteProject = asyncHandler(async (req, res) => {
  // Gate on the RAW doc pre-populate — bare ObjectIds, String() works.
  const project = await Project.findById(projectId);
  if (!project) throw new ApiError(404, "Project not found");
  if (String(project.owner) !== String(req.user._id) && req.user.role !== "admin") {
    throw new ApiError(404, "Project not found"); // existence privacy
  }

  // THE cascade — one query removes every task pointing at this project:
  const tasksDeleted = await Task.deleteMany({ project: project._id });
  await Project.findByIdAndDelete(projectId);

  res.json({ message: `Project ${projectId} deleted`, tasksDeleted: tasksDeleted.deletedCount });
});
```

**Choice: deleteMany-by-field over fetch-then-delete.** `Task.deleteMany({project})`
is ONE query that removes all matching tasks in the DB — no N round-trips,
no risk of partially-deleting a huge list. The fetch-then-delete alternative
(let hooks run, log each) only wins when you need per-doc side effects.

**Auth: membership ≠ deletability.** Members can see a project but only the
owner (or admin) may delete it — same split as tasks (createdBy/assignee
can edit, only owner deletes). Denied → 404, not 403, so outsiders can't
even confirm the project exists.

### Gotchas / honest limitation

- **No atomic transactions here.** The two deletes aren't wrapped in a
  Mongo transaction. Our free M0 Atlas tier (standalone/replset-lite)
  doesn't support multi-document transactions — M10+ does. The
  production-grade pattern would be `session.withTransaction()` around both
  deletes (all-or-nothing). Flagged, not silently glossed — an M12-style
  plan could upgrade to it later.
- `deleteMany` returns `.deletedCount` — echoing that number tells the
  client how many tasks vanished with the project.
- Order: delete tasks THEN project. Both must succeed; either failing
  surfaces as a 5xx and leaves the DB untouched (as far as each succeeded
  individually) — the transaction upgrade is what makes that truly atomic.

### Verified live (13/13)

Stranger/member delete → 404 + project still exists · invalid id → 400 ·
owner delete → 200 + `tasksDeleted: 2` + project gone + 0 orphans · delete
again → 404 · admin cascades a 3-task project · zero tasks remain.

**Phase 10 complete!** Nested routes, populate, and cascade gave the API
its relationship story. Next: Phase 11 — File Uploads (multer).