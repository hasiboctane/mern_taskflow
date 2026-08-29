// models/comment.js — the Comment blueprint: discussion attached to a task.
// Phase 4, task 4. Completes the reference chain:
//   Comment -> Task -> Project -> User
// (a comment belongs to a task, which belongs to a project, owned by a user)

const mongoose = require("mongoose");

const commentSchema = new mongoose.Schema({
  // Which task this comment is attached to (a ref to Task).
  task: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Task",
    required: [true, "A comment must belong to a task"],
  },

  // Who wrote it (a ref to User).
  author: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: [true, "A comment needs an author"],
  },

  // The actual text. Required + capped so it can't grow unbounded.
  body: {
    type: String,
    required: [true, "Comment body is required"],
    trim: true,
    maxlength: [1000, "Comment cannot be more than 1000 characters"],
  },
});

// NOTE: `timestamps: { createdAt, updatedAt }` is intentionally deferred —
// that's Phase 4's last task. Comments would love it, but we keep this task
// scoped to task/author/body so each roadmap item teaches one idea at a time.
module.exports = mongoose.model("Comment", commentSchema);