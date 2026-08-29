# 01 — Project Setup: npm, packages, environment


Covers: what `npm init` creates, `dependencies` vs `devDependencies`,
npm scripts, `nodemon` for auto-restart, `dotenv` + `.env` conventions,
and the standard Express folder layout.

## 1. `package.json` — the project's ID card

Every npm project has one. It holds the project's metadata (name,
version, description, author, license) and the list of packages installed
with npm. npm reads it to know what to install and what scripts exist.

Key fields from our setup:

```json
{
  "name": "mern-journey",
  "version": "1.0.0",
  "main": "server.js",
  "scripts": { "dev": "nodemon server.js" },
  "type": "commonjs",
  "devDependencies": { "nodemon": "^3.1.14" },
  "dependencies": { "dotenv": "^17.4.2" }
}
```

- `main` — which file is the program's entry point.
- `type: "commonjs"` — tells Node to use `require()`, not `import`.
- The `^` in `^3.1.14` means "any 3.x version at or above 3.1.14" —
  npm's default flexibility.

## 2. `dependencies` vs `devDependencies`

- `dependencies` — needed to RUN the app (dotenv, later express, mongoose).
- `devDependencies` — needed only to DEVELOP it (nodemon, later jest/eslint).

Install with `npm install X` (dependency) vs `npm install -D X`
(devDependency). Production deploys only install the former.

Gotcha: the `^` range means `npm install` can upgrade a package
within its major version — commit `package-lock.json` so everyone gets
the exact same versions.

## 3. `npm run` scripts

`"scripts"` is a mini command registry. `npm run dev` expands to
`nodemon server.js`. Anything you'd type to start/build/test the app
belongs here — one convention for everyone using the repo.

## 4. nodemon — restart on save

Without it, every change to `server.js` means Ctrl+C + re-run `node`.
nodemon watches your files and restarts the server automatically.
Alternative: Node 18.11+ has a built-in `node --watch` that does roughly
the same with no install — worth knowing, nodemon stays the standard.

Gotcha: it's a developer tool only — that's why it's a devDependency,
never installed in production.

## 5. dotenv + the `.env` convention

Secrets and settings (port, DB URI, JWT secret) must never be hardcoded.
`dotenv` loads a local `.env` file into `process.env` at startup:

```js
// Phase 2: at the top of the server file
require("dotenv").config();
const port = process.env.PORT || 5000;
```

Conventions learned here:
- `.env` holds real values → it's in `.gitignore`, never committed.
- `.env.example` holds placeholder keys → committed, so teammates know
  which variables exist.

Gotcha: `.env.example` can silently drift from what the code actually
uses — update it every time the app needs a new variable.

## 6. Empty folders and `.gitkeep`

Git doesn't track empty directories. A placeholder file named `.gitkeep`
(meaningless to git, it's just a convention) commits the folder into
existence until its first real `.js` file shows up. Delete it when the
folder gets real content.

Connects to Phase 0: `process.env` was section 5 of
`00-nodejs-fundamentals.md` — this is where it finally gets used.

**Next up:** `02-express-basics.md` (Phase 2) — the Express server that
this `package.json` just got us ready for.