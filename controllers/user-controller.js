// controllers/user-controller.js — user admin/business logic.
// Currently one admin-only action (list users). The response shape
// follows the project convention; passwords are never included.

import { User } from "../models/index.js";
import { asyncHandler } from "../middleware/async-handler.js";

// --- GET /users (admin only — guarded by protect + authorize("admin")) ----
// Returns all users, sanitized. Real apps paginate here; that's Phase 9
// (advanced querying), so this stays simple for now.
export const listUsers = asyncHandler(async (req, res) => {
  const users = await User.find().select("-password").sort({ createdAt: -1 });
  res.json({ count: users.length, users });
});
