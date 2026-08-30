# 07 — Authentication (bcrypt + JWT)

Phase 7 gives TaskFlow real user accounts: hashed passwords, register/login
endpoints, signed JWT tokens, and a `protect` middleware so authenticated
users can be identified on protected routes. Appended to (`##` sections) as
each roadmap task completes.

## 1. Password hashing with bcrypt

### The problem it solves

Storing plaintext passwords is a disaster: one database leak exposes every
account. Hashing stores only a one-way, irreversible transform of the
password — so a breach yields hashes, not usable passwords.

### Why bcrypt (the dependency choice)

- `bcrypt` — de-facto Node standard. Automatic **salt** (a random value mixed
  per-password, so identical passwords hash differently), deliberately **slow**
  (`cost`/`saltRounds`, we use 10), native + JS fallback (installs cleanly on
  Windows).
- Alternative: `argon2` — memory-hard, competition winner, slightly stronger
  against GPU brute-force, but heavier native install.

### The Mongoose hooks we added to models/user.js

```js
import bcrypt from "bcrypt";
const SALT_ROUNDS = 10;

// pre("save") middleware — automatically hash the password if it changed
userSchema.pre("save", async function () {
  if (!this.isModified("password")) return;      // don't re-hash on plain saves
  this.password = await bcrypt.hash(this.password, SALT_ROUNDS); // auto-salt
});

// instance method — verify a login candidate against the stored hash
userSchema.methods.comparePassword = async function (candidate) {
  return bcrypt.compare(candidate, this.password);
};
```

### Verified live against Atlas

- Stored value is `$2b$10$...` (a bcrypt hash), NOT the plaintext.
- `comparePassword(correct)` → `true`; `comparePassword(wrong)` → `false`.
- Re-saving an unchanged doc does NOT re-hash (isModified guard).

### Gotchas (this one bit us!)

- **Async pre("save") hooks must RETURN a promise, not call `next()`.** We
  first wrote `next()` and got `TypeError: next is not a function` — Mongoose
  awaits the returned promise for async hooks. (The `next`-callback style is
  only for synchronous hooks.)
- `isModified("password")` guard is essential — without it, every save
  re-hashes the already-hashed password and re-salts, corrupting it.
- bcrypt's `$2b$10$` prefix embeds the cost; `compare` reads it back from the
  stored hash, so there's no separate "salt storage" to manage.

## 2. Register + Login endpoints, JWT tokens

Covers: the `/auth/register` and `/auth/login` flow, `jsonwebtoken`
(JWT), why the response never echoes the password, and the auth
validation chains.

### What a JWT is (plain language)

A JSON Web Token is a **signed** string with three dot-separated parts:
header.payload.signature. The payload holds claims we choose (here:
`userId`). The signature is created with `JWT_SECRET` — the server can
verify a token wasn't forged because only it knows the secret. We do NOT
store sessions server-side; the token itself carries the identity.

```js
import jwt from "jsonwebtoken";
const token = jwt.sign({ userId: user._id }, process.env.JWT_SECRET, {
  expiresIn: "7d",
});
const payload = jwt.verify(token, process.env.JWT_SECRET); // throws if bad
```

### The register/login flow

- `POST /auth/register`: express-validator checks name/email/password →
  look for existing email (`409` if taken) → `User.create()` (the
  pre-save hook hashes the password) → respond `201` with user
  (password stripped) + token.
- `POST /auth/login`: find user by email → `comparePassword()` →
  `200` + user + token, or `401`.

### Why login says "Invalid credentials" for both cases

If we returned "no such email" vs "wrong password", attackers could
probe which emails have accounts. One generic `401` for both is the
secure practice.

### Never leak the password

Even hashed, the password field must not go out in responses. We strip
it before sending the user object.

Gotchas:
- `JWT_SECRET` must be long/random — it's in `.env`, never committed.
- `jwt.verify` **throws** on a bad/expired token — that's what the
  `protect` middleware (next task) will catch.
- Short expiry + no refresh strategy = users get logged out; "7d" is a
  learning-friendly compromise.

## 3. Centralizing JWT issuing and verification (`config/jwt.js`)

Covers: why sign/verify belong in ONE module, and the failure modes of
`jwt.verify` (expired vs invalid).

### The problem it solves

Task 2 inlined `jwt.sign` in the controller. The moment `protect`
(next box) also needs token logic, we'd have the secret read in two
files — a recipe for drift. So: `config/jwt.js` owns `signToken()` and
`verifyToken()`; controllers and middleware both import from there.

```js
// config/jwt.js — the whole token story in one file
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) { console.error("FATAL..."); process.exit(1); }

function signToken(user) {
  return jwt.sign({ id: user._id.toString(), role: user.role },
    JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || "7d" });
}

function verifyToken(token) {
  try { return jwt.verify(token, JWT_SECRET); }
  catch (err) {
    if (err instanceof jwt.TokenExpiredError) throw new ApiError(401, "Token expired");
    throw new ApiError(401, "Invalid token");
  }
}
```

Note the startup guard: a missing `JWT_SECRET` kills the process at
boot — the same fail-fast idea as `config/db.js`.

### The two failure modes of `jwt.verify`

- `TokenExpiredError` — token was valid but its `exp` claim passed.
- `JsonWebTokenError` — bad signature, malformed string, or signed with
  a different secret (e.g. after a secret rotation).

Both become `401` ApiErrors with distinct messages — the client's
recovery action is the same (log in again), but distinct messages make
debugging sane. These flow into the Phase 6 error handler, so the
response shape stays consistent for free.

### Payload reminder

`signToken` puts only `{ id, role }` in the payload. A JWT payload is
base64-encoded, not encrypted — anyone with the token can decode and
read it. The signature only proves it wasn't modified.

Gotchas:
- Imports are hoisted: a script using `config/jwt.js` standalone must
  load dotenv FIRST (e.g. `import "dotenv/config"` or our
  `config/env.js`), or `JWT_SECRET` is undefined at module-load time.
- Don't verify tokens at every opportunity "for safety" — verify once
  in middleware, attach the result to `req`, and trust it downstream.
- Changing `JWT_SECRET` instantly invalidates ALL outstanding tokens
  (users get logged out) — sometimes that's exactly what you want.

## 4. The `protect` middleware — reading tokens, attaching `req.user`

Covers: the `Authorization: Bearer` convention, router-level
`router.use(protect)`, and re-checking the user against the DB.

### What it does (in order)

```js
const protect = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization || "";
  if (!header.startsWith("Bearer ")) throw new ApiError(401, "No token provided");
  const payload = verifyToken(header.slice("Bearer ".length)); // 401s on bad tokens
  const user = await User.findById(payload.id).select("-password");
  if (!user) throw new ApiError(401, "User no longer exists");
  req.user = user; // downstream routes trust this
  next();
});
```

1. Header must be `Authorization: Bearer <token>` — anything else
   (missing, `Basic ...`, bare token) → 401 "No token provided".
2. `verifyToken` (config/jwt.js) → 401 "Token expired"/"Invalid token".
3. **Re-check the DB** — a token can outlive its user (deleted account);
   the payload alone isn't proof the user still exists.
4. Attach the fresh user doc to `req.user` (password stripped via
   `.select("-password")`), then `next()`.

### Applying it to a whole resource

```js
// routes/tasks.js
router.use(protect); // ONE line protects every route below it
```

Router-level middleware runs before all route handlers in that router —
ordering is now: protect → validation → controller. Routes WITHOUT it
(still public): `/auth/*`, the `/` smoke route.

### Why `.select("-password")`

Even though we'd never `res.json(req.user)` carelessly, defense in depth:
the hash never enters the request pipeline at all.

Gotchas:
- `req.headers.authorization` value includes the "Bearer " prefix —
  slice it off before verifying; passing "Bearer eyJ..." to jwt.verify
  fails with a confusing error.
- Protecting the router (router.use) but mounting the router publicly
  still protects every route IN it — the check travels with the router.
- From here on, tasks created via the API should get their `owner`/
  membership from `req.user`, not from client-supplied fields (Phase 8
  builds on this).

  (users get logged out) — sometimes that's exactly what you want.

