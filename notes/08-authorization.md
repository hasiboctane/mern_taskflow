# 08 — Authorization

Notes for Phase 8: role-based access, ownership checks, project
membership. First section below; later Phase 8 tasks append `##` sections.

## 1. Role-based access — the `authorize()` middleware factory

Covers: 401 vs 403, the middleware-factory pattern, and the first
admin-only endpoint.

### 401 vs 403 — finally precise

- `401 Unauthorized` really means **unauthenticated**: no token, bad
  token, expired token. "I don't know who you are."
- `403 Forbidden` means **authenticated but not allowed**: "I know
  exactly who you are, and the answer is still no."

We'd been using 401 correctly until now — there was simply no case for
403 yet. `authorize()` introduces it.

### The middleware factory pattern

```js
function authorize(...allowedRoles) {
  return (req, res, next) => {
    if (!allowedRoles.includes(req.user.role)) {
      throw new ApiError(403, "You do not have permission...");
    }
    next();
  };
}

// routes/users.js — one gate per route, configured per route:
router.get("/", protect, authorize("admin"), listUsers);
```

`authorize(...)` is a function that RETURNS a function — a factory.
Each route gets its own configured copy (`authorize("admin")`,
`authorize("admin", "member")`, ...) without duplicating the check.
It also guards its own misuse: if `protect` didn't run first,
`req.user` is undefined → 500, telling us the route was wired wrong.

### The first admin-only endpoint: `GET /users`

`controllers/user-controller.js` + `routes/users.js`, mounted at
`/users`. Ordering inside the route: `protect → authorize("admin") →
listUsers`. Users are returned `.select("-password")`-style sanitized.

### How roles change (or don't)

There's deliberately NO endpoint to self-promote to admin. Roles change
via direct DB update for now — a real admin UI comes much later. Note a
nice property: `protect` re-reads the user from the DB every request, so
a role change takes effect immediately even for tokens issued before it.

Gotchas:
- Default-secure mindset: new endpoints start PROTECTED; open them up
  deliberately, never the reverse.
- Don't trust the JWT payload's `role` — it's a snapshot from when the
  token was signed. `req.user.role` (fresh from DB) is the truth.
- 403 must not leak *why* in detail to strangers; a generic message is fine.

## 2. Ownership checks — "is this task YOURS?"

Covers: server-set ownership (`createdBy`), the fetch-then-check-then-write
pattern, field whitelisting, and why reads are scoped differently from
writes (for now).

### The design decision: where does ownership LIVE?

A task has no natural "owner" field — it has a `project` and an
`assignee`. Two designs existed:

1. Derive ownership from the project (task → project → `owner`/`members`).
2. Store a direct `createdBy` ref on the task.

We chose **2** for this task (with project membership arriving in the
next one). The roadmap's rule is "only the **owner/assignee** can edit a
task" — an assignee is a task-level fact, so task-level ownership is the
honest model. It's also cheaper: checking writes needs zero extra
queries once the task is fetched. The alternative would pay a Project
lookup on every edit.

```js
// models/task.js — added field
createdBy: {
  type: mongoose.Schema.Types.ObjectId,
  ref: "User",
  required: [true, "A task must have a creator"],
},
```

### createdBy is set by the SERVER, never the client

```js
// controllers/task-controller.js — createTask
const task = await Task.create({
  ...pickTaskFields(req.body),   // whitelist — see below
  createdBy: req.user._id,        // from the token, not the body
});
```

`protect` already attached `req.user`; that's the only trustworthy
source of "who is making this request". If `createdBy` came from the
body, any client could claim anyone's tasks by sending a different id.

### Field whitelisting — `pickTaskFields`

Only the fields in `TASK_FIELDS` are copied off the request body;
everything else (`createdBy`, `_id`, timestamps) is silently dropped.
"Never trust client input" applies to field NAMES as much as values —
without the whitelist, a client could smuggle `createdBy` through a
PATCH even though create ignores it.

### The authorization pattern: fetch → check → write

```js
const task = await Task.findById(id);          // fetch
if (!task) throw new ApiError(404, ...);       // not found
if (!canModifyTask(task, req.user))            // authorize
  throw new ApiError(403, "You do not have permission...");
const updated = await Task.findByIdAndUpdate(  // THEN write
  id, pickTaskFields(req.body), { returnDocument: "after", runValidators: true }
);
```

`canModifyTask` allows three cases: the **creator**, the **assignee**
(the person doing the work), or an **admin** (admins bypass resource
ownership, same idea as `authorize()` bypassing role gates). Comparing
ObjectIds with `String(a) === String(b)` — two ObjectIds are never
`===` to each other.

### Reads are NOT ownership-scoped (yet)

Any authenticated user can still `GET` any task. Writes are
owner-gated; reads are just auth-gated. That's deliberate for now —
scoping reads by project membership is the NEXT task's job, and doing
it half-way here would produce confusing, inconsistent visibility.

Gotchas:
- Old documents created before this change have no `createdBy` — they
  become admin/assignee-editable only. Fine for disposable dev data;
  a real migration (backfilling `createdBy`) would be its own task.
- Ordering matters: 404 before 403. Telling a stranger "this task
  exists but isn't yours" (403) leaks which ids are valid; returning
  404 for both keeps existence private. (We do 404-then-403 here
  because reads are open anyway — revisit when reads tighten.)
- `String(id) === String(id)` for ObjectId comparison — `===` on two
  ObjectIds is always false, a classic silent-auth-bug.

## 3. Project-membership checks (the visibility boundary)

### The concept

**Authentication** = who you are (JWT). **Ownership** = what you may write
(creator/assignee/admin). **Membership** = what you may *see at all* �
the third and widest boundary. A user is a project member if they are the
project's `owner` OR appear in its `members[]` array. Every task lives
inside a project, so project membership becomes the visibility wall for
all task reads AND writes.

### Why TaskFlow needed it

After task 2, any authenticated user could `GET /tasks` and see EVERY
task in the database, and create tasks in anyone's project. Ownership
guarded edits, but visibility was all-or-nothing. Real team tools (Trello,
Asana) are the opposite: you see your boards, strangers see nothing.

### The code (from controllers/task-controller.js)

```js
// one existence-check query � select("_id") because we only care THAT
// it exists, not what it contains
async function isProjectMember(projectId, userId) {
  const project = await Project.findOne({
    _id: projectId,
    $or: [{ owner: userId }, { members: userId }],
  }).select("_id");
  return Boolean(project);
}

// list scoping: find my projects, then only tasks inside them
let filter = {};
if (req.user.role !== "admin") {
  const projects = await Project.find({
    $or: [{ owner: req.user._id }, { members: req.user._id }],
  }).select("_id");
  filter = { project: { $in: projects.map((p) => p._id) } };
}
const tasks = await Task.find(filter);
```

The gate order on every by-id route: **membership first (404), then
ownership (403)**. Being removed from a project locks out even the task's
creator; admins bypass; moving a task requires membership in the
DESTINATION project.

### Gotchas

- **Existence privacy: return 404, never 403, for things a user cannot
  see.** "This task exists but isn't yours" leaks which ids are real �
  a stranger can probe ids. Non-member and missing look identical.
- `$or` + `members: userId` matches the array ELEMENT directly � no
  `$elemMatch` needed for a single scalar value.
- `select("_id")` on existence checks keeps them cheap � you'd otherwise
  drag whole documents over the network to throw them away.
- Membership checks mean extra queries per request (list = 2 queries).
  Fine at learning scale; a real app might cache or denormalize.

**Phase 8 complete** � auth (who you are), roles (what class of user),
ownership (whose resource), membership (what's visible). Next: Phase 9
brings filtering, sorting, pagination, and search to GET /tasks.
