// routes/auth.js — auth URL endpoints.
// Same thin-router / fat-controller split as routes/tasks.js: validation
// + handleValidationErrors run first, then the controller.

import { Router } from "express";
import { register, login } from "../controllers/auth-controller.js";
import { handleValidationErrors, validateRegister, validateLogin } from "../middleware/validate.js";

const router = Router();

// POST /auth/register — create an account (returns user + token)
router.post("/register", validateRegister, handleValidationErrors, register);
// POST /auth/login — verify credentials (returns user + token)
router.post("/login", validateLogin, handleValidationErrors, login);

export default router;