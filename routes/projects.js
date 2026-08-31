// routes/projects.js — project URL endpoints. Phase 10 starts with the
// NESTED task routes: one resource nested under another. app.js mounts this
// whole router at "/projects", so "/:projectId/tasks" here means
// "/projects/:projectId/tasks" out there.

import { Router } from "express";
import protect from "../middleware/protect.js";
import {
  getProject,
  getProjectTasks,
  createProjectTask,
  deleteProject,
} from "../controllers/project-controller.js";
import {
  handleValidationErrors,
  validateProjectId,
  validateCreateTaskInProject,
  validateTaskQuery,
  validateTaskQuerySort,
  validateTaskQueryPagination,
  validateTaskQuerySearch,
} from "../middleware/validate.js";

const router = Router();

// Every project route requires a logged-in user — same router-level gate
// as the tasks router: protect -> validate -> controller.
router.use(protect);

// GET /projects/:projectId — the project itself, with owner + members
// POPULATED (the "project → members" half of this roadmap box). Read-only
// detail: creating/updating projects themselves is future work.
router.get("/:projectId", validateProjectId, handleValidationErrors, getProject);

// DELETE /projects/:projectId — delete the project AND cascade-delete its
// tasks (Phase 10, task 3 — the "cascading behavior" box).
router.delete("/:projectId", validateProjectId, handleValidationErrors, deleteProject);

// GET /projects/:projectId/tasks — list ONE project's tasks, with the full
// Phase 9 query feature set (filter + sort + pagination + search) validated
// exactly like the flat GET /tasks.
router.get(
  "/:projectId/tasks",
  validateProjectId,
  validateTaskQuery,
  validateTaskQuerySort,
  validateTaskQueryPagination,
  validateTaskQuerySearch,
  handleValidationErrors,
  getProjectTasks
);

// POST /projects/:projectId/tasks — create a task inside this project.
// NOTE validateCreateTaskInProject, NOT validateCreateTask: the body must
// NOT need a project field — the URL supplies it.
router.post(
  "/:projectId/tasks",
  validateProjectId,
  validateCreateTaskInProject,
  handleValidationErrors,
  createProjectTask
);

export default router;