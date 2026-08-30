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
