// controllers/task-controller.js — business logic for tasks.
// Separating the logic from the URL routing (routes/tasks.js) keeps each
// file single-purpose: this one knows WHAT to do with a request,
// the router knows WHERE that request points.

import { Task } from "../models/index.js";
import { ApiError } from "../middleware/error-handler.js";
import { asyncHandler } from "../middleware/async-handler.js";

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

/** Copy only whitelisted fields off a body, ignoring everything else. */
function pickTaskFields(body = {}) {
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

/**
 * Wrap a by-id controller: run queryFn(id), hand the found task to
 * respondFn(task), or throw the right ApiError (400 bad id / 404 missing).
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
  respondFn(task);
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
  // createdBy comes from the AUTHENTICATED user (protect attached req.user),
  // never from req.body — the client cannot choose who owns a task.
  const task = await Task.create({
    ...pickTaskFields(req.body),
    createdBy: req.user._id,
  });

  res.status(201).json(task);
});

/**
 * List all tasks.
 * - Task.find() with NO args returns every document in the "tasks"
 *   collection as an array. Filtering/sorting/pagination come in Phase 9.
 */
export const getTasks = asyncHandler(async (req, res) => {
  const tasks = await Task.find();
  res.json({ count: tasks.length, tasks });
});

/**
 * Get a single task by :id.
 * - Task.findById() queries MongoDB by _id.
 * - The shared handleWithTask helper does the bad-id/missing-id mapping.
 */
export const getTask = asyncHandler((req, res) =>
  handleWithTask(req, res, () => Task.findById(req.params.id), (task) => res.json(task))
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
  if (!canModifyTask(task, req.user)) {
    throw new ApiError(403, "You do not have permission to modify this task");
  }

  const updated = await Task.findByIdAndUpdate(id, pickTaskFields(req.body), {
    returnDocument: "after",
    runValidators: true,
  });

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
  if (!canModifyTask(task, req.user)) {
    throw new ApiError(403, "You do not have permission to delete this task");
  }

  await task.deleteOne(); // document method — removes THIS doc
  res.json({ message: `Task ${task._id} deleted`, task });
});