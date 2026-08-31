// routes/auth.js — auth URL endpoints.
// Same thin-router / fat-controller split as routes/tasks.js: validation
// + handleValidationErrors run first, then the controller.

import { Router } from "express";
import { register, login } from "../controllers/auth-controller.js";
import { handleValidationErrors, validateRegister, validateLogin } from "../middleware/validate.js";
// Strict brute-force protection for auth endpoints (Phase 12) — see config/rates.js
import { authLimiter } from "../config/rates.js";

const router = Router();

// Auth is where brute-force login attacks happen — apply the STRICT limiter
// to this router before any auth route (10 attempts / 15 min / IP, configured
// in config/rates.js). Runs before even validation, so hammering the login
// form never touches the DB.
router.use(authLimiter);

// POST /auth/register — create an account (returns user + token)
router.post("/register", validateRegister, handleValidationErrors, register);
// POST /auth/login — verify credentials (returns user + token)
router.post("/login", validateLogin, handleValidationErrors, login);

export default router;