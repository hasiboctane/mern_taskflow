// models/task.js — the Task blueprint: TaskFlow's core resource.
// Phase 4, task 3. Uses the same `ref` pattern as Project (notes/04 §2)
// plus two new kinds of schema field: Date, and richer enums.

const mongoose = require("mongoose");

const taskSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, "Please add a task title"],
    trim: true,
    maxlength: [200, "Title cannot be more than 200 characters"],
  },

  description: {
    type: String,
    trim: true,
    maxlength: [2000, "Description cannot be more than 2000 characters"],
    default: "",
  },

  // Every task belongs to exactly one project (a ref to Project).
  project: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Project",
    required: [true, "A task must belong to a project"],
  },

  // Who is working on it. Optional until someone is assigned.
  assignee: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    default: null,
  },

  status: {
    type: String,
    // enum restricts values to exactly this set. Unknown statuses are
    // rejected by validation instead of silently stored.
    enum: ["todo", "in-progress", "done"],
    default: "todo",
  },

  priority: {
    type: String,
    enum: ["low", "medium", "high"],
    default: "medium",
  },

  // Date type: Mongoose stores it as an ISODate and validates real dates.
  // Casting a non-date string here triggers a CastError (friendly 400 later).
  dueDate: {
    type: Date,
    default: null,
  },
}, {
  // timestamps: true — createdAt/updatedAt auto-managed by Mongoose.
  timestamps: true,
});

module.exports = mongoose.model("Task", taskSchema);