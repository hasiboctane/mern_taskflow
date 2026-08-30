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

## 3. Pagination (`?limit=` / `?page=`)

### The problem it solves

`GET /tasks` used to return EVERY task the user could see. With 10 tasks
that is fine; with 10,000 it is a slow, huge, unusable response. Pagination
returns ONE PAGE of results plus the numbers a UI needs to render
"page 2 of 5" and prev/next buttons.

### Why TaskFlow needed it

The board UI (Phase 14) will show tasks in pages. The API needed to answer
three questions in one request: which slice of tasks (skip/limit), how many
total match (so the UI knows how many pages exist), and which page we are on.

### The code (from controllers/task-controller.js)

```js
const MAX_LIMIT = 100;
// Number.isFinite instead of the tempting `|| default`: Number("0") is 0,
// which is FALSY, so `Number("0") || 20` silently becomes 20 and the
// clamp-to-minimum never happens. This is the classic || falsy-0 trap.
const rawPage = Number(req.query.page);
const rawLimit = Number(req.query.limit);
const page  = Math.max(1, Number.isFinite(rawPage)  ? rawPage  : 1);
const limit = Math.min(MAX_LIMIT, Math.max(1, Number.isFinite(rawLimit) ? rawLimit : 20));
const skip  = (page - 1) * limit;

const total = await Task.countDocuments(filter); // independent of page

// find branch:
tasks = await Task.find(filter).sort(sortSpec.find).skip(skip).limit(limit);
// priority-aggregation branch needs the SAME pagination inside the pipeline:
//   { $sort }, { $skip: skip }, { $limit: limit }

res.json({
  count: tasks.length,              // docs in THIS page
  total,                            // docs matching filters overall
  page,
  pages: Math.ceil(total / limit),
  tasks,
});
```

The clamping contract: out-of-range values (page=0, limit=99999) are CLAMPED
to sane bounds rather than rejected — a slightly-too-big request should get a
sane page of data, not a 400. Only non-integer garbage (page=abc) gets 400,
from the validator chain in middleware/validate.js.

### Gotchas

1. **Two layers must agree.** Our first version had the validator rejecting
   `limit>100` with 400 while the controller was written to clamp it — the
   clamp code NEVER RAN because the stricter layer (validation) wins first.
   When you have validation + sanitization layers, the contract between them
   must be explicit: validator rejects garbage, controller owns range.

2. **The `||` falsy-0 trap.** `Number("0") || 20` is `20`, because 0 is falsy
   in JS. Use `Number.isFinite(x) ? x : default` when 0 is a meaningful value.

3. **`skip`/`limit` scale poorly at huge offsets** (Mongo must walk skipped
   docs). Fine at TaskFlow scale; the production alternative is cursor-based
   pagination (`?after=<lastId>`), which we noted for the future.

4. **Both query branches need the same pagination** — the priority sort uses
   an aggregation pipeline, so its `$skip`/`$limit` live INSIDE the pipeline,
   not on a `.skip()/.limit()` cursor.

## 4. Search (`?search=` substring matching)

The last Phase 9 feature: a `search` query param matching task titles AND
descriptions, case-insensitively — combining with filters, sort, pagination.

### The tool: a case-insensitive regex

`$options: "i"` tells MongoDB to apply a regex case-insensitively against
both fields:

```js
// controller (getTasks)
const searchTerm = typeof search === "string" ? search.trim() : "";
if (searchTerm) {
  const escaped = searchTerm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const rx = new RegExp(escaped, "i");
  clauses.push({ $or: [{ title: rx }, { description: rx }] });
}
```

### THE security rule: never interpolate user input into a regex raw

`?search=.*` would match everything (a wildcard), and `?search=(` would
throw a regex error and crash the request. The `.replace()` escapes every
regex metacharacter first, so `.*` becomes the *literal* string `.*`.
This is to regex what SQL parameterization is to SQL injection.

### The Express 5 gotcha that bit us (a FAIL test caught it)

The validator chain `.trim()`s the search param — but express-validator
sanitizers mutate `req.query`, and Express 5 re-parses `req.query` on
every access, so sanitizer mutations may NOT persist to the controller.
A whitespace-only search (`"   "`) reached the controller un-trimmed,
became a regex of spaces, and matched nothing. **Fix: trim in the
controller too.** Defense in depth: re-normalize at the point of use.

Search is just another `$and` clause — it intersects with the membership
scope and filters (stranger searching "deploy" still finds nothing),
validates length (max 100 chars, else 400), and combines with pagination
(`total` reflects the search, not the whole collection).

### Verified live (17/17)

Substring across titles (case-insensitive), description-only matches,
no-match → count 0, `search=(` → 200 not 500 (escaped), `search=.*` →
0 results (not a wildcard), search+filter intersect both ways,
search+pagination (`total` stays 2), stranger scoped out, 101-char → 400,
whitespace-only ignored, phrase with encoded space.

### Gotchas

- Regex search can't use an index efficiently — fine at TaskFlow scale;
  real full-text needs `$text` / Atlas Search (future optimization).
- `$or` inside `$and`: the `$or` matches EITHER field; the surrounding
  `$and` still intersects it with scope + filters.
- Escape BEFORE constructing the RegExp — never the other way round.

**Next up:** Phase 10 — Aggregations & Population 🍃

