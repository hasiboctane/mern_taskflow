// routes/users.js — user endpoints. Admin-only resource for now:
// every route runs protect (who are you?) then authorize("admin")
// (are you allowed?). Ordering matters: protect MUST come first,
// because authorize reads req.user which protect attaches.
import { Router } from "express";
import { listUsers } from "../controllers/user-controller.js";
import protect from "../middleware/protect.js";
import authorize from "../middleware/authorize.js";

const router = Router();

// GET /users — list all users (admin only)
router.get("/", protect, authorize("admin"), listUsers);

export default router;
