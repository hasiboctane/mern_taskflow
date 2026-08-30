// routes/tasks.js — task URL endpoints.
// A Router is "mini-app" that groups related routes; app.js later mounts
// it at a base path (app.use("/tasks", router)), so the path declared
// here is relative to that mount ("/" -> "/tasks").

import { Router } from "express";
import { createTask, getTasks, getTask } from "../controllers/task-controller.js";

const router = Router();

// POST /tasks — create a task (handled by the controller's createTask)
router.post("/", createTask);
// GET /tasks — list tasks
router.get("/", getTasks);
// GET /tasks/:id — get one task
router.get("/:id", getTask);

export default router;