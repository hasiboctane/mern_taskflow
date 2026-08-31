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