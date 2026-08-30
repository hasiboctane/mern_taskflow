# 08 — Authorization

Notes for Phase 8: role-based access, ownership checks, project
membership. First section below; later Phase 8 tasks append `##` sections.

## 1. Role-based access — the `authorize()` middleware factory

Covers: 401 vs 403, the middleware-factory pattern, and the first
admin-only endpoint.

### 401 vs 403 — finally precise

- `401 Unauthorized` really means **unauthenticated**: no token, bad
  token, expired token. "I don't know who you are."
- `403 Forbidden` means **authenticated but not allowed**: "I know
  exactly who you are, and the answer is still no."

We'd been using 401 correctly until now — there was simply no case for
403 yet. `authorize()` introduces it.

### The middleware factory pattern

```js
function authorize(...allowedRoles) {
  return (req, res, next) => {
    if (!allowedRoles.includes(req.user.role)) {
      throw new ApiError(403, "You do not have permission...");
    }
    next();
  };
}

// routes/users.js — one gate per route, configured per route:
router.get("/", protect, authorize("admin"), listUsers);
```

`authorize(...)` is a function that RETURNS a function — a factory.
Each route gets its own configured copy (`authorize("admin")`,
`authorize("admin", "member")`, ...) without duplicating the check.
It also guards its own misuse: if `protect` didn't run first,
`req.user` is undefined → 500, telling us the route was wired wrong.

### The first admin-only endpoint: `GET /users`

`controllers/user-controller.js` + `routes/users.js`, mounted at
`/users`. Ordering inside the route: `protect → authorize("admin") →
listUsers`. Users are returned `.select("-password")`-style sanitized.

### How roles change (or don't)

There's deliberately NO endpoint to self-promote to admin. Roles change
via direct DB update for now — a real admin UI comes much later. Note a
nice property: `protect` re-reads the user from the DB every request, so
a role change takes effect immediately even for tokens issued before it.

Gotchas:
- Default-secure mindset: new endpoints start PROTECTED; open them up
  deliberately, never the reverse.
- Don't trust the JWT payload's `role` — it's a snapshot from when the
  token was signed. `req.user.role` (fresh from DB) is the truth.
- 403 must not leak *why* in detail to strangers; a generic message is fine.
