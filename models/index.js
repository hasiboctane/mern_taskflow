// models/index.js — one place to import every model.
// Instead of juggling four separate imports throughout the app,
// controllers (Phase 5) can write:
//   import { User, Project, Task, Comment } from "../models/index.js";
// Note: ESM requires the FULL file path including the .js extension —
// unlike CommonJS, a bare `require("./models")` won't auto-resolve to
// index.js anymore.

import User from "./user.js";
import Project from "./project.js";
import Task from "./task.js";
import Comment from "./comment.js";

export { User, Project, Task, Comment };