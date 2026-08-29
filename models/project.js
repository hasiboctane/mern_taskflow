// models/project.js — the Project blueprint.
// Phase 4, task 2: introduces the REFERENCE pattern — how MongoDB models
// one document pointing at another.

const mongoose = require("mongoose");

const projectSchema = new mongoose.Schema({
  // `owner` is the user who created this project.
  // type: mongoose.Schema.Types.ObjectId — a 24-char Mongo document id
  // ref: "User" — tells Mongoose "this id points at the User collection",
  // which is exactly what .populate() uses in Phase 10 to fetch the full
  // user document from just this id.
  owner: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: [true, "A project must have an owner"],
  },

  // `members` — many users can work on one project. An ARRAY of ObjectIds,
  // each also referencing User. Default [] so a brand-new project can have
  // no members yet (the owner can be added separately later).
  members: [
    {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
  ],

  title: {
    type: String,
    required: [true, "Please add a project title"],
    trim: true,
    maxlength: [100, "Title cannot be more than 100 characters"],
  },

  description: {
    type: String,
    trim: true,
    maxlength: [1000, "Description cannot be more than 1000 characters"],
    // default "" so it's always a string, never null/undefined.
    default: "",
  },
}, {
  // timestamps: true — createdAt/updatedAt auto-managed by Mongoose.
  timestamps: true,
});

module.exports = mongoose.model("Project", projectSchema);