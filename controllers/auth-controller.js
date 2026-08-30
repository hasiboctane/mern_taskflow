// controllers/auth-controller.js — register/login business logic.
// Uses the User model (bcrypt hashed at save) + jsonwebtoken to issue a
// signed token on success. The client sends that token back on future
// requests; the `protect` middleware (Phase 7 box 4) verifies it.

import jwt from "jsonwebtoken";
import { User } from "../models/index.js";
import { ApiError } from "../middleware/error-handler.js";
import { asyncHandler } from "../middleware/async-handler.js";

// Reuse this token TTL everywhere a token is issued.
const TOKEN_EXPIRY = "7d";

/**
 * Create a signed JWT for a user. Payload holds the user's id + role —
 * deliberately minimal: tokens can be read by anyone (only the signature is
 * secret), so NEVER put passwords (or other secrets) in here.
 */
function signToken(user) {
  return jwt.sign(
    { id: user._id.toString(), role: user.role },
    process.env.JWT_SECRET, // from .env (dotenv loaded in server.js)
    { expiresIn: TOKEN_EXPIRY }
  );
}

/**
 * Strip the password hash before sending a user to the client.
 * Pure copy: never mutate the DB document. `user.toObject()` returns a
 * plain object copy of a Mongoose doc (minus Mongoose internals).
 */
function sanitizeUser(user) {
  const { password, ...safe } = user.toObject();
  return safe;
}

// --- POST /auth/register -----------------------------------------------------
// Validate (middleware), check email is free, create (pre-save hook hashes),
// issue token, return 201 + sanitized user + token.
export const register = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body ?? {};

  // The userSchema marks email `unique: true`, which surfaces as a Mongo
  // duplicate-key error (code 11000) -> the error handler maps it to 409.
  // We pre-check so we can answer with a friendlier message.
  const existing = await User.findOne({ email });
  if (existing) throw new ApiError(409, "Email is already registered");

  const user = await User.create({ name, email, password });

  res.status(201).json({
    ...sanitizeUser(user),
    token: signToken(user),
  });
});

// --- POST /auth/login --------------------------------------------------------
// Find by email; compare password; SAME error for wrong email vs wrong
// password (401 "Invalid credentials") so we don't leak which was wrong
// (account-enumeration defense). Issue token on success.
export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body ?? {};

  const user = await User.findOne({ email });
  // Same generic failure whether the email is unknown OR the password is
  // wrong — never hint which part failed.
  if (!user) throw new ApiError(401, "Invalid credentials");
  const ok = await user.comparePassword(password);
  if (!ok) throw new ApiError(401, "Invalid credentials");

  res.json({
    ...sanitizeUser(user),
    token: signToken(user),
  });
});