// middleware/validate.js — request validation using express-validator.
//
// express-validator lets us DECLARE rules for each field/param as an array of
// middleware. Any rule that fails records an error on the request (it does
// NOT respond — the shared handleValidationErrors below reads them AFTER the
// chains run). This validates input BEFORE it reaches the database/controller,
// so a controller can trust its inputs (".clinerules" hard requirement).

import { body, param, query, validationResult } from "express-validator";

/**
 * Run after a validation-chain array. If any rule failed, build a 400 error
 * and forward it to the centralized error handler (Express skips the route
 * handler). Otherwise call next() and let the controller run.
 */
export function handleValidationErrors(req, res, next) {
  const errors = validationResult(req);
  if (errors.isEmpty()) return next();

  // Bundle the FIRST failure's message as the headline, and keep ALL field
  // errors in `fields` so the client can fix everything in one round trip.
  const first = errors.array()[0];
  const err = new Error(first.msg);
  err.status = 400;
  err.validationErrors = errors.array();
  next(err); // -> middleware/error-handler.js
}

// --- validation chains for the Task resource ------------------------------
// Each is an array of middleware. `.optional({ values: "null" })` means the
// field passes if missing OR explicitly null (our model defaults allow null
// for assignee/dueDate). `.optional()` (no arg) means only missing/undefined
// passes; an empty string is NOT ignored.

export const validateTaskId = [
  // A 24-char Mongo ObjectId is required in the URL.
  param("id").isMongoId().withMessage("id must be a valid ObjectId"),
];

// The :projectId segment of the NESTED routes (Phase 10) — same idea as
// validateTaskId, but for the project id in /projects/:projectId/tasks.
export const validateProjectId = [
  param("projectId").isMongoId().withMessage("projectId must be a valid ObjectId"),
];

// Shared BODY field rules for CREATING a task. `project` is deliberately NOT
// in this base: the flat route (POST /tasks) requires it in the body, while
// the nested route (POST /projects/:projectId/tasks) takes it from the URL —
// each composes this base with its own project rule.
const taskCreateFields = [
  body("title")
    .isString()
    .withMessage("title must be a string")
    .trim()
    .notEmpty()
    .withMessage("title is required"),
  body("description")
    .optional()
    .isString()
    .withMessage("description must be a string")
    .trim(),
  body("assignee")
    .optional({ values: "null" })
    .isMongoId()
    .withMessage("assignee must be a valid ObjectId"),
  body("status")
    .optional()
    .isIn(["todo", "in-progress", "done"])
    .withMessage("status must be one of: todo, in-progress, done"),
  body("priority")
    .optional()
    .isIn(["low", "medium", "high"])
    .withMessage("priority must be one of: low, medium, high"),
  body("dueDate")
    .optional({ values: "null" })
    .isISO8601()
    .withMessage("dueDate must be a valid date (ISO 8601)"),
];

export const validateCreateTask = [
  ...taskCreateFields,
  body("project").isMongoId().withMessage("project must be a valid ObjectId"),
];

// Nested create (Phase 10): the same body fields, but NO project rule —
// the URL param supplies the project, and the controller gives the URL the
// final say even if a body value sneaks in.
export const validateCreateTaskInProject = [...taskCreateFields];

export const validateUpdateTask = [
  // Same field rules as create, but NOTHING is required for an update —
  // PUT the whole resource or PATCH just a couple fields; either way only
  // provided fields are checked.
  body("title")
    .optional()
    .isString()
    .withMessage("title must be a string")
    .trim()
    .notEmpty()
    .withMessage("title must not be empty"),
  body("description").optional().isString().withMessage("description must be a string").trim(),
  body("project").optional().isMongoId().withMessage("project must be a valid ObjectId"),
  body("assignee")
    .optional({ values: "null" })
    .isMongoId()
    .withMessage("assignee must be a valid ObjectId"),
  body("status")
    .optional()
    .isIn(["todo", "in-progress", "done"])
    .withMessage("status must be one of: todo, in-progress, done"),
  body("priority")
    .optional()
    .isIn(["low", "medium", "high"])
    .withMessage("priority must be one of: low, medium, high"),
  body("dueDate")
    .optional({ values: "null" })
    .isISO8601()
    .withMessage("dueDate must be a valid date (ISO 8601)"),
];

// --- validation chains for the Auth resource -------------------------------
// Register: name is required; email must LOOK like an email; password must be
// at least 6 chars (matches the User schema's minlength). Taking password
// length validation at BOTH layers keeps the schema (defence-in-depth) and
// the request (nice 400 shape) aligned.
export const validateRegister = [
  body("name")
    .isString()
    .withMessage("name must be a string")
    .trim()
    .notEmpty()
    .withMessage("name is required"),
  body("email").isEmail().withMessage("email must be a valid email").normalizeEmail(),
  body("password")
    .isString()
    .withMessage("password must be a string")
    .isLength({ min: 6 })
    .withMessage("password must be at least 6 characters"),
];

// Login: email + password must be present (presence-check only — the "is this
// a real account / right password" question is answered by the controller).
export const validateLogin = [
  body("email").isEmail().withMessage("email must be a valid email").normalizeEmail(),
  body("password").notEmpty().withMessage("password is required"),
];

// --- validation chains for GET /tasks query params (Phase 9: filtering) -----
// Query strings arrive as STRINGS (everything in a URL is text), so the rules
// are string-level checks. `query("x")` reads req.query.x, same idea as
// body()/param(). Every field is optional — no query params at all means
// "no filtering", which must stay valid. Whitelist philosophy: anything not
// declared here is IGNORED by the controller (it can never reach the DB).
export const validateTaskQuery = [
  query("status")
    .optional()
    .isIn(["todo", "in-progress", "done"])
    .withMessage("status filter must be one of: todo, in-progress, done"),
  query("priority")
    .optional()
    .isIn(["low", "medium", "high"])
    .withMessage("priority filter must be one of: low, medium, high"),
  query("assignee")
    .optional()
    .isMongoId()
    .withMessage("assignee filter must be a valid ObjectId"),
];

// --- validation chains for GET /tasks sort (Phase 9: sorting) ----------------
// Only the keys listed below are allowed — this is BOTH the validation AND
// the whitelist. A client can never inject an arbitrary sort key into
// Mongo (classic injection: `?sort=password` would otherwise let anyone
// force server-side sort by any field). Unknown sort → 400.
export const validateTaskQuerySort = [
  query("sort")
    .optional()
    .isIn(["createdAt", "-createdAt", "dueDate", "-dueDate", "title", "-title", "priority", "-priority"])
    .withMessage(
      "sort must be one of: createdAt, -createdAt, dueDate, -dueDate, title, -title, priority, -priority"
    ),
];

// --- validation chains for GET /tasks pagination (Phase 9: pagination) --------
// Only rejects genuinely non-numeric garbage ("abc") with a 400. RANGE is NOT
// enforced here on purpose: out-of-range values (page=0, limit=99999) are
// CLAMPED by the controller to sane bounds instead of rejected — a slightly-too-
// -big request should get a sane page of data, not an error. Keeping the two
// layers in agreement matters: if this chain 400'd page=0, the controller's
// clamp would never even run. `toInt()` also cleans up "5abc" → 5.
export const validateTaskQueryPagination = [
  query("page")
    .optional()
    .toInt()
    .isInt()
    .withMessage("page must be an integer"),
  query("limit")
    .optional()
    .toInt()
    .isInt()
    .withMessage("limit must be an integer"),
];

// --- search (Phase 9, task 4) -----------------------------------------------
// Only shape checks here: it must be a string of sane length. The controller
// owns the actual matching semantics (regex escaping, which fields to search).
// `.trim()` normalizes "  deploy  " -> "deploy"; an all-whitespace value
// becomes "" and the controller ignores it (same as absent).
export const validateTaskQuerySearch = [
  query("search")
    .optional()
    .isString()
    .withMessage("search must be a string")
    .trim()
    .isLength({ max: 100 })
    .withMessage("search must be at most 100 characters"),
];