# 10 — Relationships & Population

How Mongoose documents reference each other, how `.populate()` swaps
an `_id` for the full document, and how parent-child resources map to
nested REST routes.

## 1. Nested resource routes (`/projects/:id/tasks`)

**The concept.** REST expresses parent-child relationships in the URL:
`/projects/ABC/tasks` reads as "the tasks of project ABC". The parent
id travels in the path (`req.params.projectId`), so the child no longer
needs to carry its parent in the request body.

**Why TaskFlow needed it.** The flat `POST /tasks` made the client name
the target project in the body — which means the client *could lie*
about it (send a project it doesn't belong to, or spoof the field).
With the nested route, the project comes from the URL, and our
membership gate checks that URL project before anything happens.

**The code** (from `controllers/project-controller.js`):

```js
export const createProjectTask = asyncHandler(async (req, res) => {
  const project = await Project.findById(req.params.projectId);
  // 404 (not 403) — existence privacy: outsiders can't even
  // confirm the project exists
  if (!project) throw new ApiError(404, "Project not found");

  const isMember =
    String(project.owner) === String(req.user._id) ||
    project.members.some((m) => String(m) === String(req.user._id)) ||
    req.user.role === "admin";
  if (!isMember) throw new ApiError(404, "Project not found");

  // URL WINS over body — a client-supplied project field is ignored
  const task = await Task.create({
    ...pickTaskFields(req.body),
    project: project._id,
    createdBy: req.user._id,
  });
  res.status(201).json({ success: true, data: { task } });
});
```

**Refactor that made it cheap:** the filter/sort/pagination/search
machinery from Phase 9 was extracted into `queryTaskPage(baseClauses,
req)` in the task controller. Both the flat `GET /tasks` and the nested
list call the same function — one behavior, one implementation, and the
nested route got search/sort/pagination for free.

**Gotchas:**
- Still return **404 for non-members** (existence privacy), same as
  Phase 8's task gate — a 403 would leak that the project exists.
- **URL beats body**: if the body also says `project: <other-id>`,
  ignore it. Deriving identity from the URL, not client input, is the
  same principle as `createdBy: req.user._id`.
- Validate `:projectId` as an ObjectId *before* querying, or a garbage
  id becomes a CastError instead of a clean 400.

**Next:** `.populate()` — turning stored `_id`s into full documents.