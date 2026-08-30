// routes/tasks.js — task URL endpoints.
// A Router is "mini-app" that groups related routes; app.js later mounts
// it at a base path (app.use("/tasks", router)), so the path declared
// here is relative to that mount ("/" -> "/tasks").

import { Router } from "express";
import { createTask, getTasks, getTask, updateTask, deleteTask } from "../controllers/task-controller.js";

const router = Router();

// POST /tasks — create a task (handled by the controller's createTask)
router.post("/", createTask);
// GET /tasks — list tasks
router.get("/", getTasks);
// GET /tasks/:id — get one task
router.get("/:id", getTask);
// PUT /tasks/:id — full replace (all fields expected)
router.put("/:id", updateTask);
// PATCH /tasks/:id — partial update (only provided fields)
router.patch("/:id", updateTask);
// DELETE /tasks/:id — delete
router.delete("/:id", deleteTask);

export default router;