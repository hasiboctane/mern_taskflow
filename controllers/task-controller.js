// controllers/task-controller.js — business logic for tasks.
// Separating the logic from the URL routing (routes/tasks.js) keeps each
// file single-purpose: this one knows WHAT to do with a request,
// the router knows WHERE that request points.

import { Task } from "../models/index.js";

// --- shared helpers (the DRY principle: don't repeat yourself) --------------
// These three pieces were copy-pasted across getTask/updateTask/deleteTask.
// Extracting them is exactly "separation of concerns" applied at function
// level: one place owns the id-error rules, every handler reuses them.

/**
 * Check a raw :id param and validate it as a Mongo ObjectId.
 * - `mongoose.Types.ObjectId.isValid` catches strings like "abc"; but it's
 *   permissive (accepts 12-char strings), so we also enforce the 24-hex
 *   shape. Returns true only for a genuine id.
 */
function isValidObjectId(id) {
  return /^[a-f\d]{24}$/i.test(id);
}

/**
 * Send a 400 for a malformed id — the shared "your id isn't a valid id" reply.
 */
function sendInvalidId(res, id) {
  return res.status(400).json({ error: `Invalid task id: ${id}` });
}

/**
 * Wrap a controller that looks a task up by :id, translating the two
 * standard failures (bad id → 400, missing → 404) into JSON responses.
 * - `queryFn(id)` is the DB lookup to run; its result is passed to
 *   `respondFn(task)` on success.
 */
async function handleWithTask(req, res, queryFn, respondFn) {
  const { id } = req.params;
  if (!isValidObjectId(id)) return sendInvalidId(res, id);

  try {
    const task = await queryFn(id);
    if (!task) return res.status(404).json({ error: `Task ${id} not found` });
    respondFn(task);
  } catch (err) {
    if (err.name === "CastError") return sendInvalidId(res, id);
    if (err.name === "ValidationError") return res.status(400).json({ error: err.message });
    throw err;
  }
}

// --- route handlers ---------------------------------------------------------

/**
 * Create a task.
 * - Reads input from req.body (already parsed by express.json()).
 * - Task.create() writes a NEW document to MongoDB. All the schema
 *   validation from Phase 4 (required title, project, enum status, etc.)
 *   runs HERE for us — a bad value throws a Mongoose ValidationError.
 * - Returns 201 Created with the saved task (including its _id + timestamps).
 */
export async function createTask(req, res) {
  const { title, description, project, assignee, status, priority, dueDate } =
    req.body ?? {};

  try {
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
  } catch (err) {
    // All Mongoose schema failures surface as one error type. We translate
    // it into a clean 400 (client's fault) instead of a 500 crash.
    // NOTE: this inline try/catch is a stopgap — Phase 6 replaces it with
    // centralized error-handling middleware + a consistent error shape.
    if (err.name === "ValidationError") {
      return res.status(400).json({ error: err.message });
    }
    throw err; // Express 5 auto-forwards async errors to the error handler
  }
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