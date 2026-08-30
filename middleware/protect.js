// middleware/protect.js — the authentication gate for protected routes.
// Runs BEFORE a controller: reads the "Authorization: Bearer <token>"
// header, verifies the JWT, loads the matching user, and attaches it to
// req.user. Controllers downstream can then trust req.user — no route
// should have to re-check authentication itself.

import { User } from "../models/index.js";
import { ApiError } from "./error-handler.js";
import { asyncHandler } from "./async-handler.js";
import { verifyToken } from "../config/jwt.js";

/**
 * Wrap in asyncHandler so any throw becomes next(err) — landing in the
 * centralized error handler (Phase 6), which keeps every 401 response
 * in the same JSON shape as all other errors.
 */
const protect = asyncHandler(async (req, res, next) => {
  // 1. Pull the header. Format: "Authorization: Bearer eyJhbGci..."
  const header = req.headers.authorization || "";

  // 2. Must start with "Bearer " — anything else (missing header,
  //    "Basic ..." from a different auth scheme, raw token with no
  //    scheme) is rejected before we even look at a token.
  if (!header.startsWith("Bearer ")) {
    throw new ApiError(401, "No token provided");
  }

  // 3. verifyToken (config/jwt.js) throws 401 "Token expired" /
  //    "Invalid token" on bad tokens — exactly the errors we want.
  const payload = verifyToken(header.slice("Bearer ".length));

  // 4. A token can be perfectly valid while its user is GONE (e.g.
  //    account deleted, token not yet expired). Re-check the DB so
  //    req.user is always a real, current user document.
  const user = await User.findById(payload.id).select("-password");
  if (!user) {
    throw new ApiError(401, "User no longer exists");
  }

  // 5. Attach and pass control to the next middleware/controller.
  //    req.user is now available to every protected route.
  req.user = user;
  next();
});

export default protect;
