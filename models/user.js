// models/user.js — the User collection's "blueprint" lives here.
// Phase 4's first task: a Mongoose schema for User.

const mongoose = require("mongoose");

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

// Register & export the model. The string "User" is the model name; Mongoose
// talks to the "users" collection (lowercased + pluralized) in MongoDB.
// The .gitkeep placeholder in models/ can now be deleted — this is real code.
module.exports = mongoose.model("User", userSchema);