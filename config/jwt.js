// config/jwt.js — ALL token signing/verifying lives here, in one place.
// Why? Two reasons: (1) JWT_SECRET and the expiry are read in exactly one
// file, so there's a single place to rotate the secret or change the TTL;
// (2) the `protect` middleware (next task) and the auth controllers share
// the exact same functions, so issuing and verifying can never drift apart.

import jwt from "jsonwebtoken";
import { ApiError } from "../middleware/error-handler.js";

// Read once at module load. If the secret is missing we fail loudly NOW,
// at startup — not mysteriously on the first login attempt.
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  console.error("FATAL: JWT_SECRET is not set in .env — tokens can't be signed.");
  process.exit(1);
}

// Default expiry, overridable via .env (JWT_EXPIRES_IN=7d etc.).
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || "7d";

/**
 * Create a signed JWT for a user.
 * Payload is deliberately minimal — { id, role }. A JWT's payload is only
 * base64-encoded, NOT encrypted: anyone holding the token can read it.
 * Only the SIGNATURE is secret. So: never put passwords or other secrets
 * in the payload.
 */
function signToken(user) {
  return jwt.sign(
    { id: user._id.toString(), role: user.role },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES_IN }
  );
}

/**
 * Verify a token and return its payload ({ id, role, iat, exp }).
 * jwt.verify THROWS on any problem — we translate the two interesting
 * failure kinds into distinct 401 ApiErrors so the centralized error
 * handler can respond with our usual consistent JSON shape:
 *   - TokenExpiredError: the "exp" claim has passed → "Token expired"
 *   - JsonWebTokenError: bad signature / malformed / wrong secret → "Invalid token"
 * Both are 401 (auth problem), not 400 (syntax problem) — the client can
 * recover from both by logging in again.
 */
function verifyToken(token) {
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch (err) {
    if (err instanceof jwt.TokenExpiredError) {
      throw new ApiError(401, "Token expired");
    }
    throw new ApiError(401, "Invalid token");
  }
}

export { signToken, verifyToken };
