# 04 — Data Models (Mongoose Schemas)

Phase 4 turns the app's data into real, validated Mongoose models:
`User`, `Project`, `Task`, and `Comment`. This file is appended to
(`##` sections) as each task in the phase is completed.

## 1. User schema — the blueprint for every account

### What a Mongoose schema is and the problem it solves

MongoDB itself is **schemaless**: a document can have any fields, any
shapes, any typos — `pasword` would silently create a broken record.
A **Mongoose schema** declares the exact shape *before* any write:
field names, types, required/unique/minLength/enum constraints, and
defaults. It's the "contract" every user document must satisfy.

### Why we needed it in TaskFlow

`User` is the foundation of the whole app. Auth (Phase 7) needs
`email`+`password`; authorization (Phase 8) reads `role`; and
`Project`, `Task`, and `Comment` will all reference a user.

### A working example from what we just wrote

```js
// models/user.js
const userSchema = new mongoose.Schema({
  name:     { type: String, required: [true, "Please add a name"], trim: true },
  email:    { type: String, required: true, unique: true, lowercase: true,
              match: [/^\S+@\S+\.\S+$/, "Please add a valid email"] },
  password: { type: String, required: true, minlength: [6, "min 6 chars"] },
  role:     { type: String, enum: ["user", "admin"], default: "user" },
});
module.exports = mongoose.model("User", userSchema);
```

Mongoose maps `"User"` → the `users` collection (lowercase + plural),
and always adds `_id` (PK) and `__v` (version key) automatically.

### Gotchas / beginner mistakes

- `unique: true` creates a MongoDB **index**, not a validation — it's
  enforced by the DB layer, so a duplicate-email error looks different
  from a schema-validation error.
- `required: [true, "message"]` — the array form gives you a custom
  error message; bare `required: true` uses a generic one.
- Enum + default: `role` can only be `user`/`admin`, and omitting it
  silently becomes `user` — so "superadmin" is rejected, not stored.

**Next in Phase 4:** append `## 2. Project schema` after the next task.

## 2. Project schema — relationships via `ref`

### Problem: MongoDB has no "join" tables

In a relational DB you'd link two tables with a foreign key + JOIN. In
MongoDB, one document points at another by storing the target's `_id`
as a field — and Mongoose's `ref` tells it WHICH collection that id
belongs to, so later `.populate()` can replace the id with the full
document on read.

### What we wrote

```js
// models/project.js
const projectSchema = new mongoose.Schema({
  owner:   { type: mongoose.Schema.Types.ObjectId, ref: "User",
             required: [true, "A project must have an owner"] },
  members: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }], // [] default
  title:   { type: String, required: true, trim: true,
             maxlength: [100, "Title cannot be more than 100 characters"] },
  description: { type: String, trim: true, default: "",
             maxlength: [1000, "Description cannot be more than 1000 characters"] },
});
module.exports = mongoose.model("Project", projectSchema);
```

- `owner: ObjectId ref: "User"` — a project always belongs to one user.
- `members` — an ARRAY of the same ref (a user can be on many projects).
- Storing ids is cheap and normal; `.populate()` in Phase 10 turns them
  into full user documents at read time.

### Gotchas / beginner mistakes

- **Manual id matching is a trap:** don't compare a user input string
  to `owner.toString()` when Phase 5 could use `.findOne({ owner: _id })`.
- `members` is an array of `ObjectId` — pushing a plain string that
  isn't a valid 24-hex id throws a **CastError**, not a friendly message.
- A `ref` is declaration only — Mongoose won't auto-fetch the owner
  until you call `.populate()`; until then you have raw ids.

## 3. Task schema — the app's core resource

### What we added and why

`Task` is the heart of TaskFlow: it ties a unit of work to a project
and a person, and carries workflow state (status, priority, due date).
It reuses the `ref` pattern from `Project` (notes/04 §2) plus two new
field features we hadn't seen yet:

- **`Date`** — Mongoose validates real dates (an invalid string throws
  a **CastError**) and stores them as Mongo `ISODate`.
- **Richer `enum`** — `status` (`todo`/`in-progress`/`done`) and
  `priority` (`low`/`medium`/`high`) restrict values to exact sets.

### What we wrote

```js
// models/task.js
const taskSchema = new mongoose.Schema({
  title:       { type: String, required: true, trim: true, maxlength: 200 },
  description: { type: String, default: "", maxlength: 2000 },
  project:     { type: mongoose.Schema.Types.ObjectId, ref: "Project",
                 required: [true, "A task must belong to a project"] },
  assignee:    { type: mongoose.Schema.Types.ObjectId, ref: "User",
                 default: null },
  status:      { type: String, enum: ["todo", "in-progress", "done"],
                 default: "todo" },
  priority:    { type: String, enum: ["low", "medium", "high"],
                 default: "medium" },
  dueDate:     { type: Date, default: null },
});
module.exports = mongoose.model("Task", taskSchema);
```

- A task belongs to exactly one project (`ref: "Project"`, required).
- `assignee` is optional (null until someone is assigned).
- `status`/`priority`/`dueDate` all have safe defaults so a new task is
  immediately valid and expects sensible values.

### Gotchas / beginner mistakes

- **Enum values are case-sensitive and exact** — `"backlog"` is rejected
  unless you list it. Add new statuses to the enum array, don't hack round it.
- **`Date` mis-casting is silent-rescue free** — `dueDate: "not-a-date"`
  produces a `CastError`, which Phase 6's error middleware will turn into a
  clean 400. Until then it's a generic validation message.
- With `timestamps` still off (Phase 4's last item), there are no
  `createdAt`/`updatedAt` fields yet.

**Next in Phase 4:** append `## 4. Comment schema` after the next task.

## 4. Comment schema — completing the reference chain

### Why we kept it small

A comment is the simplest thing in TaskFlow: "someone said this, about
this task." It needs exactly `task`, `author`, and `body` — nothing
more. Keeping it minimal is a feature, not a shortcut: every field is
required, so a comment can never be half-formed, and the reference
chain `Comment -> Task -> Project -> User` is complete.

### What we wrote

```js
// models/comment.js
const commentSchema = new mongoose.Schema({
  task:   { type: mongoose.Schema.Types.ObjectId, ref: "Task",
            required: [true, "A comment must belong to a task"] },
  author: { type: mongoose.Schema.Types.ObjectId, ref: "User",
            required: [true, "A comment needs an author"] },
  body:   { type: String, required: true, trim: true,
            maxlength: [1000, "Comment cannot be more than 1000 characters"] },
});
module.exports = mongoose.model("Comment", commentSchema);
```

### Gotchas / beginner mistakes

- **Both refs are required** — a comment without `task` or without
  `author` is meaningless, and Mongoose will reject it.
- The `Comment -> Task -> Project -> User` chain is 4 models long:
  populate only fetches ONE level at a time unless you use nested
  populate (Phase 10 covers this).
- A comment has no natural default fields — so `required` everywhere is
  the right call, vs the partial-default approach we used on Task.

**Next in Phase 4:** the phase's final item — schema validation thoroughness,
default values, and `timestamps` across all four models.

## 5. Schema options: `timestamps`, plus validation & defaults roundup

### What `timestamps: true` does

The second argument to `new mongoose.Schema({...}, { timestamps: true })`
is for OPTIONS, not fields. With it, Mongoose silently manages two more
fields for you: `createdAt` (set once on create) and `updatedAt` (refreshed
automatically on every save/update). You never write them by hand — and
they're real `Date` objects, not strings.

We saw it live: a saved comment got both timestamps; editing it kept
`createdAt` and bumped only `updatedAt`.

### Validation & defaults — the full picture across all four models

| Model | required | enum/default | unique | Date | maxlength/trim | refs |
|---|---|---|---|---|---|---|
| User | name,email,password | role user/admin | email | – | pw≥6 | – |
| Project | owner,title | members [] | – | – | title≤100,desc≤1000 | owner,members→User |
| Task | title,project | status/priority | – | dueDate | title≤200,desc≤2000 | project→Project, assignee→User |
| Comment | task,author,body | – | – | – | body≤1000 | task→Task, author→User |

### Gotchas / beginner mistakes

- **`timestamps` is schema OPTIONS** — putting `timestamps: true` inside
  the field object (first arg) silently does nothing / stores weird data.
- `createdAt`/`updatedAt` are set on `.save()` / `.create()`, NOT on
  `new Model()` — a bare `const c = new Comment(...)` has them undefined
  until it's persisted.
- `findByIdAndUpdate` etc. DO bump `updatedAt`, but beware `{ new: false }`
  returns the pre-update doc — return `{ new: true }` to see the refresh.

This closes out Phase 4. **Next phase:** Phase 5 — Basic CRUD (Tasks) 🟡🍃