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
  const { title, description, project, assignee, status, priority, dueDate } =
    req.body ?? {};

  const task = await Task.create({
    title,
    description,
    project,
    assignee,
    status,
    priority,
    dueDate,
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
 * Update a task.
 * - Handles BOTH PUT (replace) and PATCH (partial) semantics.
 * - `{ returnDocument: "after" }` returns the post-update document.
 * - `runValidators: true` enforces schema rules on the update.
 */
export const updateTask = asyncHandler((req, res) =>
  handleWithTask(
    req,
    res,
    (id) =>
      Task.findByIdAndUpdate(id, req.body ?? {}, {
        returnDocument: "after",
        runValidators: true,
      }),
    (task) => res.json(task)
  )
);

/**
 * Delete a task.
 * - Task.findByIdAndDelete(id) removes the document and returns it (or null
 *   if not found).
 * - Hard delete; soft delete is the alternative.
 * - Returns 200 + the deleted doc.
 */
export const deleteTask = asyncHandler((req, res) =>
  handleWithTask(
    req,
    res,
    (id) => Task.findByIdAndDelete(id),
    (task) => res.json({ message: `Task ${task._id} deleted`, task })
  )
);