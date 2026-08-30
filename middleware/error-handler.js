// middleware/error-handler.js — Express error-handling middleware.
//
// What makes this an ERROR handler (not normal middleware): the FOUR-arg
// signature `(err, req, res, next)`. Express specifically looks for a 4-arg
// function when an error is thrown anywhere upstream or next(err) is called,
// and routes every error here.
//
// This is the "consistent API error response shape" home — every error in
// the whole app ends up at this one place, so it answers the same way.

/**
 * Map a known error to an HTTP status code. Unknown errors stay 500.
 */
function errorStatus(err) {
  // Malformed Mongo id / bad cast ("abc" as an ObjectId)
  if (err.name === "CastError") return 400;

  // Schema validation (required/enum/etc. from Phase 4 models)
  if (err.name === "ValidationError") return 400;

  // Duplicate unique key — Mongo error code 11000 (e.g. duplicate email)
  if (err.name === "MongoServerError" && err.code === 11000) return 409;

  // Malformed JSON body (<- express.json() throws THIS via next(err))
  // body-parser throws a SyntaxError with type === 'entity.parse.failed'
  if (err.type === "entity.parse.failed") return 400;

  // Everything else is genuinely "the server broke"
  return 500;
}

/**
 * The single JSON shape every error response uses:
 *   { success: false, error: { code: <http status>, message: <text> } }
 * 4xx responses keep their useful message; 5xx hide internal detail
 * (and the stack) outside development mode.
 */
export function errorHandler(err, req, res, next) {
  const status = errorStatus(err);

  const body = {
    success: false,
    error: {
      code: status,
      message:
        status >= 500 && process.env.NODE_ENV === "production"
          ? "Internal server error"
          : err.message,
    },
  };

  // Only attach the stack in development — never in production.
  if (status >= 500 && process.env.NODE_ENV !== "production") {
    body.error.stack = err.stack;
  }

  res.status(status).json(body);
}