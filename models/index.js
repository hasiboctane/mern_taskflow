// models/index.js — one place to import every model.
// Instead of juggling four separate requires throughout the app,
// controllers (Phase 5) can write:
//   const { User, Project, Task, Comment } = require("../models");
// This is the standard Mongoose pattern for a growing model folder.

const User = require("./user");
const Project = require("./project");
const Task = require("./task");
const Comment = require("./comment");

module.exports = { User, Project, Task, Comment };