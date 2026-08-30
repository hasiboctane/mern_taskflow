// middleware/async-handler.js — async error wrapper.
//
// Why this exists: an `async` controller that THROWS (our ApiError pattern)
// must have that error forwarded to the centralized error handler. Express 5
// does this automatically for async handlers; Express 4 did NOT — an uncaught
// rejection in an async route crashed the process. asyncHandler makes the
// forwarding EXPLICIT and version-proof:
//   asyncHandler(async (req, res) => { throw new ApiError(404, ...) })
//          -> catches it -> next(err) -> our errorHandler
// Handlers written this way stay pure `async (req, res)` with zero try/catch.

/**
 * Wrap an async Express handler. Returns a normal 3-arg middleware function
 * that runs the handler inside a resolved promise and forwards any rejection
 * to next(err) — always, no matter the Express version.
 */
export function asyncHandler(fn) {
  return function (req, res, next) {
    Promise.resolve(fn(req, res, next)).catch(next); // rejection -> next(err)
  };
}