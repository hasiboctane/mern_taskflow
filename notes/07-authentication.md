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
