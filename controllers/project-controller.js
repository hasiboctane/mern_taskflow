// controllers/project-controller.js — business logic for PROJECT-scoped
// operations. Phase 10 starts with the NESTED task routes: the URL
// /projects/:projectId/tasks expresses the parent-child relationship
// ("tasks of this project") instead of the client naming the project in the
// request body like the flat POST /tasks route does.

import { Task, Project } from "../models/index.js";
import { ApiError } from "../middleware/error-handler.js";
import { asyncHandler } from "../middleware/async-handler.js";
// Reuse, don't duplicate: pickTaskFields (field whitelist) and queryTaskPage
// (Phase 9 filter/sort/pagination/search machinery) live in the task
// controller — the nested routes behave IDENTICALLY to the flat ones.
import { pickTaskFields, queryTaskPage, buildTaskQueryClauses } from "./task-controller.js";

// Which refs to hydrate in PROJECT responses. Whitelist of fields, same
// rule as TASK_POPULATE in the task controller.
const PROJECT_POPULATE = [
  { path: "owner", select: "name email" },
  { path: "members", select: "name email" },
];

/**
 * May this user see this project (and thus its tasks)? Owner, listed member,
 * or admin. Checked on the ALREADY-LOADED document — no extra query, unlike
 * task-controller's isProjectMember() which starts from a task id and must
 * ask the DB which project it belongs to.
 */
function isProjectMemberDoc(project, user) {
  if (user.role === "admin") return true;
  if (String(project.owner) === String(user._id)) return true;
  return project.members.some((m) => String(m) === String(user._id));
}

/**
 * Load the :projectId param's project, or throw. "Missing" and
 * "exists-but-you're-not-a-member" BOTH answer 404 — telling an outsider
 * "this project exists, you just can't see it" would let them probe which
 * ids are real (existence privacy, same rule as tasks).
 */
async function loadProjectForMember(req) {
  const { projectId } = req.params;
  const project = await Project.findById(projectId);
  // Malformed ids never reach here — validateProjectId already 400s them.
  if (!project) throw new ApiError(404, `Project ${projectId} not found`);
  if (!isProjectMemberDoc(project, req.user)) {
    throw new ApiError(404, `Project ${projectId} not found`);
  }
  return project;
}

/**
 * GET /projects/:projectId — the project detail, with owner + members
 * POPULATED (the "project → members" half of this roadmap box).
 *
 * SUBTLE ordering: the membership gate runs on the RAW document (where
 * project.owner is a bare ObjectId), and only THEN do we re-fetch with
 * populate. Comparing a POPULATED document with String() would produce
 * "[object Object]" and 404 the legitimate owner — a classic populate trap.
 */
export const getProject = asyncHandler(async (req, res) => {
  const { projectId } = req.params;

  // Gate on the raw doc first (bare ObjectIds — String() works).
  const raw = await Project.findById(projectId);
  if (!raw) throw new ApiError(404, `Project ${projectId} not found`);
  if (!isProjectMemberDoc(raw, req.user)) {
    throw new ApiError(404, `Project ${projectId} not found`); // existence privacy
  }

  // THEN fetch the hydrated version for the response.
  const project = await Project.findById(projectId).populate(PROJECT_POPULATE);
  res.json(project);
});

/**
 * DELETE /projects/:projectId — delete the project AND its tasks (cascade).
 *
 * Auth: deleting a project is OWNER/ADMIN only — membership (can SEE it) is
 * separate from ownership (can DELETE it), same as the task rules. A member
 * who isn't the owner gets 404, not 403 (existence privacy).
 *
 * The cascade: `Task.deleteMany({ project })` removes every task pointing at
 * this project in ONE query (the deleteMany-by-field form). The two deletes
 * are NOT wrapped in a Mongo transaction — the free M0 Atlas tier doesn't
 * support multi-document transactions; a real deployment (M10+) should wrap
 * both in `session.withTransaction()` for atomicity. Flagged here rather
 * than silently claimed.
 */
export const deleteProject = asyncHandler(async (req, res) => {
  const { projectId } = req.params;

  // Gate on the raw doc (bare ObjectIds; String() works pre-populate).
  const project = await Project.findById(projectId);
  if (!project) throw new ApiError(404, `Project ${projectId} not found`);
  const isOwner = String(project.owner) === String(req.user._id);
  if (!isOwner && req.user.role !== "admin") {
    throw new ApiError(404, `Project ${projectId} not found`); // existence privacy
  }

  // Cascade: first remove every task in this project, then the project.
  // Order matters only for tidiness (the tasks' docs are going away too) —
  // both must succeed for the operation to count as done.
  const tasksDeleted = await Task.deleteMany({ project: project._id });
  await Project.findByIdAndDelete(projectId);

  res.json({
    message: `Project ${projectId} deleted`,
    tasksDeleted: tasksDeleted.deletedCount,
  });
});

/**
 * GET /projects/:projectId/tasks — one project's tasks, with the FULL Phase 9
 * feature set (filter/sort/pagination/search) via the shared queryTaskPage.
 * The base scope clause is an EXACT project match — the membership question
 * was already answered by the gate above, so we don't need the $in list.
 */
export const getProjectTasks = asyncHandler(async (req, res) => {
  const project = await loadProjectForMember(req);
  // The exact-project scope clause PLUS the client's filter/sort/search
  // clauses (Phase 9) — validating the query params without APPLYING them
  // would silently ignore ?status/?sort/?page/?search.
  const clauses = [{ project: project._id }, ...buildTaskQueryClauses(req)];
  res.json(await queryTaskPage(clauses, req));
});

/**
 * POST /projects/:projectId/tasks — create a task INSIDE a project.
 * THE key nested-resource idea: `project` comes from the URL PARAM, not the
 * body. We spread the picked body fields first, then set project LAST —
 * object spread keeps the LAST value for a duplicated key, so even if the
 * client sends a body project, the URL WINS. The client cannot lie about
 * which project it is creating into.
 */
export const createProjectTask = asyncHandler(async (req, res) => {
  const project = await loadProjectForMember(req);
  const task = await Task.create({
    ...pickTaskFields(req.body),
    project: project._id, // URL param — final say, overriding any body value
    createdBy: req.user._id, // server-side identity, same rule as flat create
  });
  res.status(201).json(task);
});