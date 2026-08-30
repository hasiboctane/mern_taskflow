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