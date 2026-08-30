// middleware/authorize.js — role-based access control.
// `protect` (Phase 7) answers "who are you?"; THIS answers "are you
// allowed?". A user who fails here gets 403 Forbidden — different from
// 401: they ARE authenticated, just not permitted.

import { ApiError } from "./error-handler.js";

/**
 * A middleware FACTORY: a function that RETURNS middleware.
 * We need one differently-configured gate per route
 * (authorize("admin"), authorize("admin", "member"), ...) — a factory
 * lets each route get its own copy without copy-pasting the check.
 *
 * Usage:  router.get("/users", protect, authorize("admin"), listUsers)
 *
 * @param {...string} allowedRoles - roles that may pass
 * @returns {(req,res,next)=>void} Express middleware
 */
function authorize(...allowedRoles) {
  return (req, res, next) => {
    // protect must have run first — req.user is its output.
    if (!req.user) {
      throw new ApiError(500, "authorize() used without protect() before it");
    }
    if (!allowedRoles.includes(req.user.role)) {
      throw new ApiError(403, "You do not have permission to perform this action");
    }
    next();
  };
}

export default authorize;
