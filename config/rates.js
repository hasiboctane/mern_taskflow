// config/rates.js — environment-aware rate limits + CORS config (Phase 12).
// ALL of this is environment-sensitive: the dev frontend runs on a different
// origin than prod, and limits that make sense locally are wrong in prod.
// One module owns the whole story so behavior changes in ONE place.

import rateLimit from "express-rate-limit";

/**
 * CORS allow-list.
 * Defines which ORIGINS may call the API. An origin is protocol+host+port
 * (e.g. "http://localhost:5173") — requesters WITHOUT an origin header (curl,
 * server-to-server) are always allowed by cors; this decides for browsers.
 *
 * - dev: Vite's default React port (5173) + our own server port (5000).
 * - prod: read CORS_ORIGIN from env (comma-separated), since we can't know
 *   your deploy URL at build time. No env var -> no cross-origin calls
 *   allowed (fail-closed: an overly-permissive CORS is a security hole).
 */
const devOrigins = ["http://localhost:5173", "http://localhost:5000"];
const prodOrigins = (process.env.CORS_ORIGIN || "")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

export const corsOptions = {
  origin: process.env.NODE_ENV === "production" ? prodOrigins : devOrigins,
  credentials: true, // allow cookies/Authorization headers (JWT auth)
};

/**
 * General API limiter — every route.
 * 300 requests / 10 minutes per IP is generous for a UI but stops scripts.
 * (In-memory store is fine for ONE process; a cluster would need Redis.)
 * A rate-limit hit responds 429 Too Many Requests — our error handler keeps
 * that status (errorStatus returns err.status for ApiError-style).
 */
export const apiLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,   // 10 minutes
  max: 300,                    // per IP
  standardHeaders: true,       // "RateLimit-*" headers so clients can see their budget
  legacyHeaders: false,
  message: {
    success: false,
    error: { code: 429, message: "Too many requests — please slow down and try again later." },
  },
});

/**
 * STRICT limiter for /auth/* — the brute-force shield.
 * Login/register are where attackers hammer credentials. 10 attempts per
 * 15 minutes per IP stops scripted guessing cold while being plenty for a
 * real (human) user. Applied INSIDE routes/auth.js so it only guards auth.
 */
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: { code: 429, message: "Too many auth attempts — try again in a few minutes." },
  },
});