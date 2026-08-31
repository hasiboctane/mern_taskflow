# 13 — Testing (jest + supertest + mongodb-memory-server)

The project's testing conventions (in .clinerules) finally become real:
a real test runner, real HTTP assertions against the Express app, and an
isolated in-memory database so no test ever touches your Atlas cluster.

## 1. The tooling and why

| Tool | Job |
|---|---|
| **jest** | Test runner + assertions (`describe`/`it`/`expect`). Runs `*.test.js` files. |
| **supertest** | Fires requests at the **Express app object** — `request(app).get("/tasks")` — no network port. This is EXACTLY why `app.js` is separate from `server.js` (since Phase 2): tests import the app, server.js owns the port. |
| **mongodb-memory-server** | Downloads + runs a REAL Mongo binary in-process on a random port. Tests hit a throwaway in-memory DB, NEVER Atlas. |
| **cross-env** | Sets `NODE_ENV=test` cross-platform (Windows-safe env in scripts). |

## 2. Wiring (all the things we learned, stitched together)

`jest.config.js`:
```js
export default {
  testEnvironment: "node",
  roots: ["<rootDir>/tests"],
  testMatch: ["**/?(*.)+(test).js"],
  verbose: true,
};
```
The npm script:
```json
"test": "cross-env NODE_ENV=test node --experimental-vm-modules node_modules/jest/bin/jest.js"
```
- `--experimental-vm-modules` is REQUIRED: our package is ESM (`"type":
  "module"`), and jest needs the flag to import ESM test files. (Without
  it: "Must use import to load ES Module".)
- `cross-env NODE_ENV=test` so the app under test runs in test mode.

`tests/setup.js` — the "connection setup/teardown lives here" file. Runs at
import: sets `NODE_ENV=test` + a `JWT_SECRET` (config/jwt.js EXITS if missing)
+ placeholder `MONGODB_URI` (so config/db.js import never hits Atlas).
Exports `startTestDB()` / `stopTestDB()` for the integration tests.
**Import-order gotcha:** the test file must `import "../../setup.js"` FIRST,
so env is set before `app.js` → `config/jwt.js` loads (and exits without a
secret). Jest doesn't load `.env`.

`tests/integration/routes/tasks.routes.test.js`: beforeAll starts the
in-memory DB + seeds a real owner/member/project/task; supertest hits the
real app with real signed JWTs (signToken from config/jwt.js) — testing the
REAL auth/membership/validation paths.

`tests/unit/models/task.model.test.js`: pure schema validation via
`validateSync()` — no DB, no network. Tests required/enum/default rules.

## 3. The ESM + jest battle (real errors we hit)

1. **"FATAL: JWT_SECRET is not set"** — jest doesn't load `.env`, so
   config/jwt.js's boot guard fired. Fixed in tests/setup.js with a
   dedicated test secret.
2. **"Must use import to load ES Module"** — jest 30 running `.js` as CJS.
   The `--experimental-vm-modules` flag in the npm script fixes it.
3. **Populated `createdBy`** — Phase 10 makes create responses return
   `createdBy` as an OBJECT not an ObjectId; the test asserted the wrong
   shape first.

## 4. Verified live

`npm test` → **2 suites, 17 tests pass** (10 integration + 7 unit) in ~3s
against in-memory Mongo. The integration suite covers: unauthenticated 401,
membership-scoped list, create (201 + populated createdBy), get/update/
delete (200), non-member 404 existence privacy, validation 400 shape,
unknown-id 404.

Gotchas:
- **Keep the import order** in test files (setup first) or jsut re-set env
  in beforeAll — the fix here was one line.
- mongodb-memory-server downloads a binary on first run (slow start once);
  `.mongodb-binaries/` is gitignored, `coverage/` too.
- Jest is a devDependency — `npm install` won't ship it to production.

**Next phase:** Phase 14 — React Frontend Setup (Vite + React + routing).