// routes/tasks.js — task URL endpoints.
// A Router is "mini-app" that groups related routes; app.js later mounts
// it at a base path (app.use("/tasks", router)), so the path declared
// here is relative to that mount ("/" -> "/tasks").

import { Router } from "express";
import { createTask, getTasks, getTask, updateTask, deleteTask, addTaskAttachment } from "../controllers/task-controller.js";
import {
  handleValidationErrors,
  validateCreateTask,
  validateUpdateTask,
  validateTaskId,
  validateTaskQuery,
  validateTaskQuerySort,
  validateTaskQueryPagination,
  validateTaskQuerySearch,
} from "../middleware/validate.js";
// protect runs FIRST on every task route: no valid token -> no access.
// Ordering matters: protect -> validate -> controller.
import protect from "../middleware/protect.js";
// multer middleware — parses multipart bodies and writes the file to disk.
import { upload } from "../middleware/upload.js";

const router = Router();

// `protect` is a ROUTER-LEVEL middleware: passing it as the middle
// argument to router.use() applies it to every route below — one line
// protects the whole resource, instead of adding it to each route.
router.use(protect);

// POST /tasks — create a task (validated first, then controller)
router.post("/", validateCreateTask, handleValidationErrors, createTask);
// GET /tasks — list tasks (filters + sort + pagination + search validated first)
router.get(
  "/",
  validateTaskQuery,
  validateTaskQuerySort,
  validateTaskQueryPagination,
  validateTaskQuerySearch,
  handleValidationErrors,
  getTasks
);
// GET /tasks/:id — get one task (validate the id param first)
router.get("/:id", validateTaskId, handleValidationErrors, getTask);
// PUT /tasks/:id — full replace (validate id + provided fields)
router.put("/:id", validateTaskId, validateUpdateTask, handleValidationErrors, updateTask);
// PATCH /tasks/:id — partial update (validate id + provided fields)
router.patch("/:id", validateTaskId, validateUpdateTask, handleValidationErrors, updateTask);
// DELETE /tasks/:id — delete (validate the id param first)
router.delete("/:id", validateTaskId, handleValidationErrors, deleteTask);
// POST /tasks/:id/attachments — upload + attach a file (multer reads the
// multipart body; "attachment" is the form field name the client must use)
router.post(
  "/:id/attachments",
  validateTaskId,
  handleValidationErrors,
  upload.single("attachment"),
  addTaskAttachment
);

export default router;