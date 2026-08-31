// controllers/task-controller.js — business logic for tasks.
// Separating the logic from the URL routing (routes/tasks.js) keeps each
// file single-purpose: this one knows WHAT to do with a request,
// the router knows WHERE that request points.

import { Task, Project } from "../models/index.js";
import { ApiError } from "../middleware/error-handler.js";
import { asyncHandler } from "../middleware/async-handler.js";

// --- populate config (Phase 10) ----------------------------------------------
// Which refs to hydrate in TASK responses, and WHICH FIELDS of them. Explicit
// field WHITELIST (not a "-password" blocklist) so a new sensitive field can't
// leak by accident. NOTE `project` is deliberately NOT populated — task
// responses already carry the project id, and hydrating it on every list item
// would bloat responses (nested GET /projects/:id returns the project with
// members when the client wants the full picture).
// Works in BOTH branches of queryTaskPage: find() results hydrate via the
// .populate() chain, and AGGREGATION results (plain objects) hydrate via the
// static Task.populate(docs, ...) call.
const TASK_POPULATE = [
  { path: "assignee", select: "name email" },
  { path: "createdBy", select: "name email" },
];

// --- shared helper (the DRY principle: don't repeat yourself) -----------------
// One place owns the "find a task by id, or throw the right error" flow.
// Errors are THROWN as ApiError / propagate up; asyncHandler (used by the
// exported handlers below) forwards anything thrown to the centralized
// error handler — so no controller carries a try/catch.

function isValidObjectId(id) {
  return /^[a-f\d]{24}$/i.test(id);
}

// --- ownership helpers (Phase 8: authorization) -------------------------------
// Only the fields listed here may come from a request body. This is the
// server-side guard against a client spoofing fields the server should own
// (createdBy, _id, timestamps) — "never trust client input" applies to FIELD
// NAMES as much as field values.

const TASK_FIELDS = [
  "title",
  "description",
  "project",
  "assignee",
  "status",
  "priority",
  "dueDate",
];

/** Copy only whitelisted fields off a body, ignoring everything else.
 * EXPORTED: the nested project routes (Phase 10) reuse the same whitelist. */
export function pickTaskFields(body = {}) {
  const picked = {};
  for (const field of TASK_FIELDS) {
    if (body[field] !== undefined) picked[field] = body[field];
  }
  return picked;
}

/**
 * May this user modify this task? Three ways to be allowed:
 * 1. they created it (createdBy — set server-side at creation),
 * 2. they are assigned to it (assignee — the person doing the work),
 * 3. they are an admin (admins bypass resource ownership, same as
 *    `authorize()` lets them bypass role gates).
 */
function canModifyTask(task, user) {
  if (user.role === "admin") return true;
  if (task.assignee && String(task.assignee) === String(user._id)) return true;
  if (task.createdBy && String(task.createdBy) === String(user._id)) return true;
  return false;
}

// --- project membership (Phase 8, task 3: the visibility boundary) ------------
// Ownership decides who may WRITE a task; membership decides who may SEE the
// project and its tasks at all. A user is a member if they own the project
// OR appear in its members[] array. One existence-check query — select("_id")
// because we only care THAT it exists, not what it contains.

async function isProjectMember(projectId, userId) {
  const project = await Project.findOne({
    _id: projectId,
    $or: [{ owner: userId }, { members: userId }],
  }).select("_id");
  return Boolean(project);
}

/**
 * Can this user see this task? Admins see everything; everyone else must be
 * a member of the task's project. NOTE: callers treat "no" as 404, not 403 —
 * revealing "this task exists but you can't see it" would leak which ids
 * are real (existence privacy).
 */
async function canViewTask(task, user) {
  if (user.role === "admin") return true;
  return isProjectMember(task.project, user._id);
}

/**
 * Wrap a by-id controller: run queryFn(id), hand the found task to
 * respondFn(task), or throw the right ApiError (400 bad id / 404 missing).
 * respondFn may be async (it might need DB checks of its own).
 */
async function handleWithTask(req, res, queryFn, respondFn) {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new ApiError(400, `Invalid task id: ${id}`);

  let task;
  try {
    task = await queryFn(id);
  } catch (err) {
    // Mongoose low-level cast errors are the client's fault -> 400.
    // (ValidationError no longer originates here; express-validator catches
    // schema-level input up front, and findByIdAndUpdate's runValidators
    // failures propagate raw to the centralized handler.)
    if (err.name === "CastError") throw new ApiError(400, err.message);
    throw err;
  }

  if (!task) throw new ApiError(404, `Task ${id} not found`);
  await respondFn(task);
}

// --- route handlers (wrapped with asyncHandler => zero try/catch) -------------

/**
 * Create a task.
 * - Reads input from req.body (already validated by express-validator).
 * - Task.create() writes a new document; any Mongoose error propagates to
 *   the centralized error handler.
 * - Returns 201 Created with the saved task (including its _id + timestamps).
 */
export const createTask = asyncHandler(async (req, res) => {
  // Membership check BEFORE any write: you may only add tasks to projects
  // you own or belong to. 404 (not 403) — a project you can't see might as
  // well not exist (existence privacy).
  const isAdmin = req.user.role === "admin";
  if (!isAdmin && !(await isProjectMember(req.body.project, req.user._id))) {
    throw new ApiError(404, "Project not found");
  }

  // createdBy comes from the AUTHENTICATED user (protect attached req.user),
  // never from req.body — the client cannot choose who owns a task.
  const task = await Task.create({
    ...pickTaskFields(req.body),
    createdBy: req.user._id,
  });

  // Hydrate the refs before responding — same shape as every other
  // task response (assignee/createdBy are objects, not raw ids).
  await task.populate(TASK_POPULATE);
  res.status(201).json(task);
});

/**
 * List tasks — scoped to membership. First find the projects this user
 * owns or belongs to, then fetch only tasks inside them. Admins skip the
 * scoping and see everything. (Filtering/sorting/pagination: Phase 9.)
 */
// --- sort helper (Phase 9, task 2) -------------------------------------------
// translateSortToSpec: takes a WHITELISTED sort string ("-createdAt") and
// returns a Mongoose sort object ({ createdAt: -1 }). Used by getTasks.
// `priority` is special: the enum values (low/medium/high) sort wrongly
// alphabetically (high < low < medium), so we sort by a numeric weight via
// a small aggregation instead of find().sort(). Everything else uses the
// fast, indexed-friendly find().sort() path.
function translateSortToSpec(sortParam) {
  const descending = sortParam.startsWith("-");
  const key = descending ? sortParam.slice(1) : sortParam;
  const dir = descending ? -1 : 1;

  // createdAt / dueDate / title sort directly on the schema field.
  if (["createdAt", "dueDate", "title"].includes(key)) {
    return { find: { [key]: dir } };
  }
  // priority -> needs numeric weighting (handled with an aggregation).
  if (key === "priority") {
    return { priority: { dir } };
  }
  return { find: {} }; // unreachable: whitelist already rejects unknown keys
}

/**
 * Build the CLIENT-CONTROLLED query clauses (filters + search) from req.query.
 * EXPORTED + shared with the nested project routes (Phase 10) so both list
 * endpoints behave IDENTICALLY. Membership scope is deliberately NOT built
 * here — the flat route scopes to "all my projects" while the nested route
 * scopes to "exactly this project", so that clause belongs to the caller.
 */
export function buildTaskQueryClauses(req) {
  const clauses = [];

  const { status, priority, assignee, search } = req.query;
  const clientFilter = {};
  if (status) clientFilter.status = status;
  if (priority) clientFilter.priority = priority;
  if (assignee) clientFilter.assignee = assignee;
  if (Object.keys(clientFilter).length > 0) clauses.push(clientFilter);

  // --- search (Phase 9, task 4) -----------------------------------------------
  // Case-insensitive SUBSTRING match on title OR description, via Mongo regex.
  // Chosen over a $text index because TaskFlow is small and users expect
  // substring matching ("deplo" finds "deployment"); a text index matches
  // whole words and needs a collection index — noted as the at-scale upgrade.
  // SECURITY: the search term is USER INPUT. Interpolated raw, a term like
  // ".*" or "(" would widen the match or throw a regex error — so we escape
  // every regex metacharacter first.
  // NOTE we trim HERE, in the controller, even though the validator also
  // trims: express-validator sanitizers mutate req.query, but Express 5
  // re-parses req.query on every access, so sanitizer mutations may NOT
  // persist. Never trust that upstream sanitization reached you — a
  // whitespace-only search ("   ") must mean "no search", not a regex
  // of spaces that matches nothing.
  const searchTerm = typeof search === "string" ? search.trim() : "";
  if (searchTerm) {
    const escaped = searchTerm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    clauses.push({
      $or: [
        { title: { $regex: escaped, $options: "i" } },
        { description: { $regex: escaped, $options: "i" } },
      ],
    });
  }

  return clauses;
}

/**
 * The shared list engine (Phase 10 extraction): turns visibility CLAUSES
 * into one filter, then applies sort + pagination + total count (all the
 * Phase 9 machinery) and returns the page payload. EXPORTED so the nested
 * project routes run the exact same code path as GET /tasks — one engine,
 * two entry points, no duplicated query logic to drift apart.
 */
export async function queryTaskPage(clauses, req) {
  // $and:[] matches NOTHING in Mongo, so only add it when there's >1 clause.
  let filter = {};
  if (clauses.length === 1) filter = clauses[0];
  else if (clauses.length > 1) filter = { $and: clauses };

  // --- sorting (whitelisted via validateTaskQuerySort) -----------------------
  const sortSpec = translateSortToSpec(req.query.sort || "-createdAt");

  // --- pagination (validated via validateTaskQueryPagination, then CLAMPED) --
  // Defaults: page 1, limit 20. Requests are always clamped to sane bounds —
  // page=0 → 1, limit=0 → 1, limit=99999 → MAX_LIMIT. This is "defense in
  // depth": even a buggy/direct call bypassing validation can't produce a
  // runaway query.
  const MAX_LIMIT = 100;
  // NOTE the Number.isFinite check instead of the tempting `|| default`:
  // Number("0") is 0, which is FALSY in JS, so `Number("0") || 20` would
  // silently become 20 — the ||-default swallows legitimate 0 and the
  // clamp-to-minimum never happens. Number.isFinite answers "did the client
  // actually send a number?" without truthiness traps; NaN (from "abc")
  // fails it, 0 passes it.
  const rawPage = Number(req.query.page);
  const rawLimit = Number(req.query.limit);
  const page = Math.max(1, Number.isFinite(rawPage) ? rawPage : 1);
  const limit = Math.min(MAX_LIMIT, Math.max(1, Number.isFinite(rawLimit) ? rawLimit : 20));
  const skip = (page - 1) * limit;

  // Total matching docs (independent of page) so the client can render
  // "page 2 of 5" and build prev/next links.
  const total = await Task.countDocuments(filter);

  let tasks;
  if (sortSpec.priority) {
    // Priority sort: rank low=1, medium=2, high=3, then order by that rank.
    const ranked = await Task.aggregate([
      { $match: filter },
      {
        $addFields: {
          __rank: {
            $switch: {
              branches: [
                { case: { $eq: ["$priority", "low"] }, then: 1 },
                { case: { $eq: ["$priority", "medium"] }, then: 2 },
                { case: { $eq: ["$priority", "high"] }, then: 3 },
              ],
              default: 0,
            },
          },
        },
      },
      { $sort: { __rank: sortSpec.priority.dir } },
      { $skip: skip }, // pagination inside the pipeline
      { $limit: limit },
    ]);
    tasks = ranked.map(({ __rank, ...t }) => t); // strip temp field
    // Aggregation results are PLAIN OBJECTS (not hydrated Mongoose docs), so
    // the .populate() chain used on the find branch doesn't apply. Mongoose's
    // STATIC populate works on plain objects too — same options, both paths.
    tasks = await Task.populate(tasks, TASK_POPULATE);
  } else {
    tasks = await Task.find(filter).sort(sortSpec.find).skip(skip).limit(limit).populate(TASK_POPULATE);
  }

  return {
    count: tasks.length, // docs in THIS page
    total, // docs matching the filters overall
    page,
    pages: Math.ceil(total / limit), // total pages (0 pages for 0 tasks)
    tasks,
  };
}

/**
 * List tasks (flat) — membership-scoped (Phase 8), filterable/sortable/
 * paginated/searchable (Phase 9) via the shared engine. The scope clause is
 * the ONLY thing that differs from the nested project list (Phase 10):
 * here it's "tasks in ANY project I belong to", there it's "tasks in THIS
 * project" — same engine after that.
 */
export const getTasks = asyncHandler(async (req, res) => {
  const clauses = [];

  if (req.user.role !== "admin") {
    const projects = await Project.find({
      $or: [{ owner: req.user._id }, { members: req.user._id }],
    }).select("_id");
    clauses.push({ project: { $in: projects.map((p) => p._id) } });
  }

  clauses.push(...buildTaskQueryClauses(req));

  res.json(await queryTaskPage(clauses, req));
});

/**
 * Get a single task by :id — readable only inside the task's project
 * membership boundary (admins bypass). Non-members get the same 404 as a
 * genuinely missing id, so ids can't be probed.
 */
export const getTask = asyncHandler((req, res) =>
  handleWithTask(
    req,
    res,
    () => Task.findById(req.params.id).populate(TASK_POPULATE),
    async (task) => {
      if (!(await canViewTask(task, req.user))) {
        throw new ApiError(404, `Task ${req.params.id} not found`);
      }
      res.json(task);
    }
  )
);

/**
 * Update a task (PUT = full replace, PATCH = partial — same handler).
 * Authorization first: fetch the task, check the caller may modify it,
 * THEN write. `{ returnDocument: "after" }` returns the post-update doc;
 * `runValidators: true` enforces schema rules on the update.
 * Note: updates are whitelisted through pickTaskFields, so a client cannot
 * smuggle createdBy/_id into an update either.
 */
export const updateTask = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new ApiError(400, `Invalid task id: ${id}`);

  const task = await Task.findById(id);
  if (!task) throw new ApiError(404, `Task ${id} not found`);

  // Membership boundary FIRST (404 — can't see it), ownership SECOND
  // (403 — can see it but may not touch it). Being removed from a project
  // locks out even the task's creator.
  if (!(await canViewTask(task, req.user))) {
    throw new ApiError(404, `Task ${id} not found`);
  }
  if (!canModifyTask(task, req.user)) {
    throw new ApiError(403, "You do not have permission to modify this task");
  }

  // Moving a task to a different project requires membership in the
  // DESTINATION project too.
  const body = pickTaskFields(req.body);
  if (body.project && String(body.project) !== String(task.project)) {
    const isAdmin = req.user.role === "admin";
    if (!isAdmin && !(await isProjectMember(body.project, req.user._id))) {
      throw new ApiError(404, "Project not found");
    }
  }

  const updated = await Task.findByIdAndUpdate(id, body, {
    returnDocument: "after",
    runValidators: true,
  });

  // Hydrate refs — update responses match the shape of create/get.
  await updated.populate(TASK_POPULATE);
  res.json(updated);
});

/**
 * Delete a task — same authorization gate as update: creator, assignee,
 * or admin. Hard delete (soft delete is the alternative); returns the
 * removed doc so the client can see exactly what was deleted.
 */
export const deleteTask = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new ApiError(400, `Invalid task id: ${id}`);

  const task = await Task.findById(id);
  if (!task) throw new ApiError(404, `Task ${id} not found`);
  // Same boundary order as update: membership (404) then ownership (403).
  if (!(await canViewTask(task, req.user))) {
    throw new ApiError(404, `Task ${id} not found`);
  }
  if (!canModifyTask(task, req.user)) {
    throw new ApiError(403, "You do not have permission to delete this task");
  }

  await task.deleteOne(); // document method — removes THIS doc
  // The doc is gone from MongoDB, but it's still in memory — populate works
  // fine on it (it queries the users collection, not the deleted task).
  await task.populate(TASK_POPULATE);
  res.json({ message: `Task ${task._id} deleted`, task });
});

/**
 * POST /tasks/:id/attachments — attach an uploaded file to a task.
 * A file has TWO parts: the bytes on disk (multer already wrote them and put
 * info in req.file) and the record in the task's attachments[] array (this
 * handler's job). Ownership gate reuses canModifyTask — same people who can
 * edit the task can attach files.
 */
export const addTaskAttachment = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new ApiError(400, `Invalid task id: ${id}`);

  // multer ran BEFORE this handler (route-level middleware). If no file was
  // attached, it never set req.file — a clean 400 beats a confusing crash.
  if (!req.file) throw new ApiError(400, "No file uploaded (multipart field name: attachment)");

  const task = await Task.findById(id);
  if (!task) throw new ApiError(404, `Task ${id} not found`);
  if (!(await canViewTask(task, req.user))) throw new ApiError(404, `Task ${id} not found`);
  if (!canModifyTask(task, req.user)) {
    throw new ApiError(403, "You do not have permission to modify this task");
  }

  // Record ONLY the metadata (never the bytes) in the attachments array.
  task.attachments.push({
    filename: req.file.filename,
    originalName: req.file.originalname,
    mimetype: req.file.mimetype,
    size: req.file.size,
    uploadedBy: req.user._id,
  });
  await task.save();

  res.status(201).json(task);
});