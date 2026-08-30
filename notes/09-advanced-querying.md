# 09 — Advanced Querying

Phase 9 makes `GET /tasks` genuinely useful: filtering by status/priority/
assignee, sorting, pagination, and basic text search. Appended to
(`##` sections) as each roadmap task completes.

## 1. Filtering query params (?status=&priority=&assignee=)

### The two filter layers, merged with $and

A `GET /tasks` result is now the intersection of TWO independent filters:

1. **Membership scope** (Phase 8) — projects the user can see. The client
   has NO influence over this layer.
2. **Client filters** — `?status=`, `?priority=`, `?assignee=`, chosen by
   the caller.

Because the layers are independent, a client can only ever NARROW its own
visibility (intersection) — it can never widen it. That's the security
property that matters: filtering can't be used to probe other projects.

```js
// controllers/task-controller.js — getTasks
const andClauses = [];
if (req.user.role !== "admin") {
  const projects = await Project.find({
    $or: [{ owner: req.user._id }, { members: req.user._id }],
  }).select("_id");
  andClauses.push({ project: { $in: projects.map((p) => p._id) } });
}
const { status, priority, assignee } = req.query;
const clientFilter = {};
if (status) clientFilter.status = status;
if (priority) clientFilter.priority = priority;
if (assignee) clientFilter.assignee = assignee;
if (Object.keys(clientFilter).length > 0) andClauses.push(clientFilter);

let filter = {};
if (andClauses.length === 1) filter = andClauses[0];
else if (andClauses.length > 1) filter = { $and: andClauses };
const tasks = await Task.find(filter);
```

The `$and` juggling: one clause can be the filter directly; two or more
need `$and` to combine them; zero clauses means "no filtering" → `{}`.

### Query strings arrive as STRINGS

Everything in a URL is text — `?status=todo` gives the string `"todo"`.
So validation is string-level: `isIn(["todo","in-progress","done"])`,
`isMongoId()` for assignee. express-validator's `query("x")` reads
`req.query.x`, same idea as `body()`/`param()`.

### Whitelist philosophy

Only `status`, `priority`, `assignee` are declared in `validateTaskQuery`.
Anything else in the query string is simply ignored — it never reaches the
DB. Whitelisting (not blacklisting) means new sensitive params are safe by
default.

### Verified live (12/12)

Single filter, combined filters, empty-result combinations, invalid values
→ 400 (`status=hacked`), unknown params ignored, admin (no membership
scope) still filters, and — the key one — a filter cannot reveal tasks in
a hidden project (still count 1, not 2).

Gotchas:
- `$and: []` matches NOTHING (MongoDB quirk) — never emit it; `{}` means
  "all". The one-clause/`$and`-many branching above handles this.
- Validate query params like any other input — a `?status=anything` must
  be a 400, not a silent "no results".
- Assignment of filters must be whitelisted by KEY too — a client could
  otherwise smuggle `?project=<id>` to probe a specific project.

## 2. Sorting (`?sort=`)

### The security decision: whitelist, never echo into Mongo

The naive implementation — `Task.find().sort(req.query.sort)` — is an
injection: a client sends `?sort=password` (or worse) and forces Mongo to
sort by a field that reveals structure. Our fix is a **whitelist** in
`validateTaskQuerySort` that doubles as validation:

```js
query("sort")
  .optional()
  .isIn(["createdAt", "-createdAt", "dueDate", "-dueDate", "title", "-title", "priority", "-priority"])
  .withMessage("sort must be one of: ...");
```

A client can only choose from KNOWN, server-approved keys. `?sort=password`
→ clean 400. The direction prefix (`-`) is a server-side convention — the
test even throws `?sort=createdAt;db.dropDatabase()` and gets a 400.

### The controller maps a whitelisted string to a Mongoose sort

```js
function translateSortToSpec(sortParam) {
  const descending = sortParam.startsWith("-");
  const key = descending ? sortParam.slice(1) : sortParam;
  const dir = descending ? -1 : 1;
  if (["createdAt", "dueDate", "title"].includes(key)) return { find: { [key]: dir } };
  if (key === "priority") return { priority: { dir } };
  return { find: {} }; // unreachable — whitelist already rejected
}
// getTasks:
const sortSpec = translateSortToSpec(sort || "-createdAt"); // default newest first
tasks = await Task.find(filter).sort(sortSpec.find);
```

### priority needs a numeric weight — via aggregation

Sorting the enum alphabetically gives `high < low < medium` (wrong!). So
`sort=priority` uses a small **aggregation pipeline** instead:

```js
await Task.aggregate([
  { $match: filter },
  { $addFields: { __rank: { $switch: { branches: [
    { case: { $eq: ["$priority", "low"] }, then: 1 },
    { case: { $eq: ["$priority", "medium"] }, then: 2 },
    { case: { $eq: ["$priority", "high"] }, then: 3 },
  ], default: 0 } } } },
  { $sort: { __rank: dir } },
]);
// then .map strips the temp __rank field from the output
```

`$match` filters like `find()`, `$addFields` computes, `$sort` orders —
a different Mongoose API that becomes more powerful later (Phase 10's
`$lookup`, etc.).

### Gotchas (reality check — this one surprised the test!)

- **MongoDB sorts `null` FIRST in ascending order** (`null < any date`).
  `sort=dueDate` ascending returns no-dueDate tasks before overdue ones —
  often the opposite of what a board wants. Two fixes: sort descending
  (nulls go last) or use an aggregation to rank nulls high. Our test caught
  this as a "FAIL" that was actually correct Mongo behavior — worth knowing
  so you don't "fix" working code.
- Custom sort must be **case-before-order**: translate `-createdAt` into
  `{ createdAt: -1 }`, never pass the raw string into `.sort()`.
