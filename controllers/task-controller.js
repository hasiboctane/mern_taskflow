// controllers/task-controller.js — business logic for tasks.
// Separating the logic from the URL routing (routes/tasks.js) keeps each
// file single-purpose: this one knows WHAT to do with a request,
// the router knows WHERE that request points.

import { Task } from "../models/index.js";
import { ApiError } from "../middleware/error-handler.js";

// --- shared helper (the DRY principle: don't repeat yourself) -----------------
// One place owns the "find a task by id, or throw the right error" flow,
// and every by-id handler reuses it. Errors are THROWN as ApiError (never
// formatted inline) so the centralized error handler answers in ONE shape.

/**
 * Check a raw :id param. The routes already validate with express-validator;
 * this is a belt-and-suspenders guard in case a controller is called directly
 * (e.g. from a test) without going through the route middleware.
 */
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

  try {
    const task = await queryFn(id);
    if (!task) throw new ApiError(404, `Task ${id} not found`);
    respondFn(task);
  } catch (err) {
    // Mongoose low-level cast/validation errors (anything express-validator
    // didn't already catch upstream) are always the client's fault -> 400.
    if (err.name === "CastError" || err.name === "ValidationError") {
      throw new ApiError(400, err.message);
    }
    throw err; // ApiError or anything unexpected keeps propagating
  }
}

// --- route handlers ---------------------------------------------------------

/**
 * Create a task.
 * - Reads input from req.body (already validated by express-validator).
 * - Task.create() writes a NEW document to MongoDB. A ValidationError here
 *   propagates up to the centralized handler, which maps it to a 400 and
 *   formats the consistent error shape — no inline error response needed.
 * - Returns 201 Created with the saved task (including its _id + timestamps).
 */
export async function createTask(req, res) {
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
}

/**
 * List all tasks.
 * - Task.find() with NO args returns every document in the "tasks"
 *   collection as an array. Filtering/sorting/pagination come in Phase 9.
 */
export async function getTasks(req, res) {
  const tasks = await Task.find();
  res.json({ count: tasks.length, tasks });
}

/**
 * Get a single task by :id.
 * - Task.findById() queries MongoDB by _id.
 * - The shared handleWithTask helper does the bad-id/missing-id mapping.
 */
export const getTask = (req, res) =>
  handleWithTask(req, res, () => Task.findById(req.params.id), (task) => res.json(task));

/**
 * Update a task.
 * - Handles BOTH PUT (replace) and PATCH (partial) semantics: findByIdAndUpdate
 *   applies whatever fields are given, so a full replacement and a partial
 *   merge work with the same call.
 * - `{ returnDocument: "after" }` makes Mongoose RETURN the post-update
 *   document.
 * - `runValidators: true` is required for findByIdAndUpdate to run the
 *   schema's `required`/`enum`/etc. validators.
 */
export const updateTask = (req, res) =>
  handleWithTask(
    req,
    res,
    (id) =>
      Task.findByIdAndUpdate(id, req.body ?? {}, {
        returnDocument: "after",
        runValidators: true,
      }),
    (task) => res.json(task)
  );

/**
 * Delete a task.
 * - Task.findByIdAndDelete(id) removes the document and returns it (or null
 *   if not found).
 * - Hard delete (the doc is gone); soft delete is the alternative for
 *   audit-history needs.
 * - Returns 200 + the deleted doc (some APIs send 204 No Content instead).
 */
export const deleteTask = (req, res) =>
  handleWithTask(
    req,
    res,
    (id) => Task.findByIdAndDelete(id),
    (task) => res.json({ message: `Task ${task._id} deleted`, task })
  );