// models/user.js — the User collection's "blueprint" lives here.
// Phase 4's first task: a Mongoose schema for User.

import mongoose from "mongoose";
// bcrypt — one-way password hashing with automatic salt. We NEVER store a
// plaintext password; only bcrypt's irreversible hash goes in MongoDB.
// (Alternative: argon2 — modern memory-hard winner of the PHC; bcrypt is the
//  de-facto Node standard, has native/JS fallback, most widely documented.)
import bcrypt from "bcrypt";

// Cost factor for bcrypt. Higher = slower to hash AND to crack. 10 is the
// sensible default: ~100-200ms per hash, enough to make brute-force grinding
// expensive. (bcrypt's `saltRounds` === the `cost`.)
const SALT_ROUNDS = 10;

// A Schema describes ONE document's shape: fields, types, validation,
// defaults. Mongoose enforces it on every write to the "users" collection.
const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, "Please add a name"],
    trim: true, // strips surrounding whitespace: "  Alex  " -> "Alex"
  },

  email: {
    type: String,
    required: [true, "Please add an email"],
    unique: true, // no two users can share an email (creates a unique index)
    lowercase: true, // always stored lowercase, so login is case-insensitive
    match: [/^\S+@\S+\.\S+$/, "Please add a valid email"], // basic format check
  },

  // NOTE: this field stores the PASSWORD HASH, never the plaintext password.
  // Phase 7 (bcrypt) will compute and store the hash here.
  password: {
    type: String,
    required: [true, "Please add a password"],
    minlength: [6, "Password must be at least 6 characters"],
  },

  role: {
    type: String,
    enum: ["user", "admin"], // only these two values are allowed
    default: "user", // new users start as regular users
  },
}, {
  // Second argument to the Schema constructor — options, not fields.
  // timestamps: true makes Mongoose auto-manage createdAt and updatedAt:
  // set once on create, refreshed automatically on every update/save. We
  // never touch these fields by hand. (Phase 4's wrap-up task applied this
  // across all four models.)
  timestamps: true,
});

// --- password hashing hooks --------------------------------------------------
// Mongoose `pre("save")` middleware runs BEFORE a document is saved. If the
// password was set or changed (`isModified("password")`), we hash it so only
// the hash ever reaches MongoDB. Re-saving an unchanged doc skips hashing,
// so we don't re-hash an already-hashed password.
userSchema.pre("save", async function () {
  if (!this.isModified("password")) return;

  // `this` is the user document being saved. bcrypt.hash() generates a
  // random salt internally and returns `$2b$10$<salt><hash>` — the cost is
  // baked into the string, so comparing later needs no stored salt.
  // NOTE: for an async pre("save") hook we return a promise and DON'T call
  // next() — Mongoose awaits the returned promise to know when we're done.
  this.password = await bcrypt.hash(this.password, SALT_ROUNDS);
});

// --- instance method: verify a plaintext candidate against the stored hash --
// Available on any User document as `user.comparePassword(candidate)`.
// bcrypt.compare re-hashes the candidate (using the cost embedded in the
// stored hash) and returns true iff it matches. Timing-safe — bcrypt handles   // that internally.
userSchema.methods.comparePassword = async function (candidate) {
  return bcrypt.compare(candidate, this.password);
};

// Register & export the model. The string "User" is the model name; Mongoose
// talks to the "users" collection (lowercased + pluralized) in MongoDB.
// The .gitkeep placeholder in models/ can now be deleted — this is real code.
export default mongoose.model("User", userSchema);