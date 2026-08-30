// controllers/task-controller.js — business logic for tasks.
// Separating the logic from the URL routing (routes/tasks.js) keeps each
// file single-purpose: this one knows WHAT to do with a request,
// the router knows WHERE that request points.

import { Task } from "../models/index.js";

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
 * - Two DIFFERENT failures:
 *     • invalid format id ("abc")  -> Mongoose throws a CastError (400)
 *     • valid format, not in DB    -> findById returns null (404)
 *   We distinguish them so the client gets the right status code.
 */
export async function getTask(req, res) {
  const { id } = req.params;

  try {
    const task = await Task.findById(id);

    if (!task) {
      return res.status(404).json({ error: `Task ${id} not found` });
    }

    res.json(task);
  } catch (err) {
    // "abc" (or any non-24-hex string) -> CastError -> 400 Bad Request.
    if (err.name === "CastError") {
      return res.status(400).json({ error: `Invalid task id: ${id}` });
    }
    throw err;
  }
}

/**
 * Update a task.
 * - Handles BOTH PUT (replace) and PATCH (partial) semantics: findByIdAndUpdate
 *   applies whatever fields are given, so a full replacement and a partial
 *   merge work with the same call.
 * - `{ returnDocument: "after" }` makes Mongoose RETURN the post-update
 *   document. (This replaces the older `new: true` — same effect, but the
 *   deprecation warning is gone.)
 * - `runValidators: true` is required for findByIdAndUpdate to run the
 *   schema's `required`/`enum`/etc. validators. (By default, update
 *   operations only run update validators, not schema validators — this
 *   option turns the real ones back on.)
 */
export async function updateTask(req, res) {
  const { id } = req.params;
  const updateData = req.body ?? {};

  try {
    const task = await Task.findByIdAndUpdate(id, updateData, {
      returnDocument: "after",
      runValidators: true,
    });

    if (!task) {
      return res.status(404).json({ error: `Task ${id} not found` });
    }

    res.json(task);
  } catch (err) {
    if (err.name === "CastError") {
      return res.status(400).json({ error: `Invalid task id: ${id}` });
    }
    if (err.name === "ValidationError") {
      return res.status(400).json({ error: err.message });
    }
    throw err;
  }
}

/**
 * Delete a task.
 * - Task.findByIdAndDelete(id) removes the document and returns it (or null
 *   if not found). That returned doc is what we echo back to the client so
 *   they know exactly what got removed.
 * - This is a HARD delete — the document is gone. A soft delete (setting a
 *   `deletedAt` flag + filtering queries) is the alternative when you need
 *   audit history; TaskFlow keeps tasks ephemeral, so hard-delete wins here.
 * - We send 200 + the deleted doc. Many APIs send 204 No Content instead
 *   (no body); 200+payload is friendlier for learning/debugging.
 */
export async function deleteTask(req, res) {
  const { id } = req.params;

  try {
    const task = await Task.findByIdAndDelete(id);

    if (!task) {
      return res.status(404).json({ error: `Task ${id} not found` });
    }

    res.json({ message: `Task ${id} deleted`, task });
  } catch (err) {
    if (err.name === "CastError") {
      return res.status(400).json({ error: `Invalid task id: ${id}` });
    }
    throw err;
  }
}