# TaskFlow — Project Roadmap

A Trello/Asana-style task & project manager, built step by step to learn
the MERN stack. Each checkbox = one Cline session = one git commit = one
notes file (per Phase, `.clinerules`).

Legend: 🟢 Node.js 🟡 Express 🍃 MongoDB/Mongoose ⚛️ React 🔐 Security

---

## Phase 0 — Node.js Fundamentals (no npm packages yet) 🟢

- [ ] CommonJS modules: `require` / `module.exports`
- [ ] Core module: `fs` (readFile/writeFile, sync vs async, `fs.promises`)
- [ ] Core module: `path` (join, resolve, extname, basename)
- [ ] Core module: `os` (platform, cpus, freemem, homedir)
- [ ] Core module: `process` (argv, env, exit codes)
- [ ] `events` module and `EventEmitter`
- [ ] Core module: `http` — build a raw server with no framework
- [ ] Callbacks → Promises → async/await refresher

_(Starter notes file already provided: `notes/00-nodejs-fundamentals.md`)_

## Phase 1 — Project Setup

- [x] `npm init`, understand `package.json` fields
- [x] Git init, `.gitignore`, first commit
- [x] `nodemon` for dev auto-restart
- [x] `dotenv` and `.env` conventions
- [x] Folder structure: `routes/ controllers/ models/ middleware/ config/`

## Phase 2 — Basic Express Server 🟡

- [x] Install Express, create `app.js`/`server.js`
- [x] Request/response cycle, `req`/`res` basics
- [x] Routing basics (`GET`, `POST`, route params, query params)
- [x] Middleware concept: `app.use`, order of execution
- [x] `express.json()` body parsing

## Phase 3 — MongoDB Connection 🍃

- [x] MongoDB Atlas (or local) setup
- [x] Install & configure Mongoose
- [x] Connection handling, connection events, retry basics

## Phase 4 — Data Models 🍃

- [x] `User` schema (name, email, password hash, role)
- [x] `Project` schema (owner, members, title, description)
- [x] `Task` schema (project ref, assignee, status, due date, priority)
- [x] `Comment` schema (task ref, author, body)
- [x] Schema validation, default values, timestamps

## Phase 5 — Basic CRUD (Tasks) 🟡🍃

- [x] `POST /tasks` — create
- [x] `GET /tasks` / `GET /tasks/:id` — read
- [x] `PUT /tasks/:id` / `PATCH /tasks/:id` — update
- [x] `DELETE /tasks/:id` — delete
- [x] Controller/route separation

## Phase 6 — Validation & Error Handling

- [x] Centralized error-handling middleware
- [x] Request validation (`express-validator` or `zod`)
- [x] Consistent API error response shape
- [x] Async error wrapper (avoid repetitive try/catch)

## Phase 7 — Authentication 🔐

- [x] POST /auth/register and POST /auth/login
- [x] Password hashing with `bcrypt`
- [ ] `POST /auth/register`, `POST /auth/login`
- [ ] JWT issuing and verification
- [ ] `protect` middleware (reads token, attaches `req.user`)

## Phase 8 — Authorization 🔐

- [ ] Role-based access (admin vs member)
- [ ] Ownership checks (only the owner/assignee can edit a task)
- [ ] Project-membership checks

## Phase 9 — Advanced Querying 🍃

- [ ] Filtering (status, priority, assignee)
- [ ] Sorting
- [ ] Pagination (`limit`, `skip`/cursor-based)
- [ ] Search (basic text match)

## Phase 10 — Relationships & Population 🍃

- [ ] Nested resource routes (`/projects/:id/tasks`)
- [ ] `.populate()` for refs (task → assignee, project → members)
- [ ] Cascading behavior (deleting a project and its tasks)

## Phase 11 — File Uploads

- [ ] `multer` setup
- [ ] Attach files to tasks (avatars/attachments)
- [ ] Storage strategy basics (local vs cloud, mention only)

## Phase 12 — Production-shaped Middleware 🔐

- [ ] `helmet`, `cors`, rate limiting
- [ ] Logging with `morgan`
- [ ] Environment-based config (dev vs prod)

## Phase 13 — Testing

- [ ] `jest` + `supertest` basics
- [ ] Testing one CRUD route end-to-end
- [ ] Test database strategy (isolated DB via `mongodb-memory-server`,
      never the real dev/Atlas database)

## Phase 14 — React Frontend Setup ⚛️

- [ ] Vite + React project init
- [ ] Routing (`react-router`)
- [ ] Folder structure: `components/ pages/ hooks/ context/ api/`

## Phase 15 — API Integration ⚛️

- [ ] `axios` instance with base URL
- [ ] Fetching & displaying tasks list
- [ ] Loading/error states

## Phase 16 — Auth Flow ⚛️🔐

- [ ] Login/register forms
- [ ] Token storage strategy (and its tradeoffs)
- [ ] Protected routes, auth context

## Phase 17 — CRUD UI ⚛️

- [ ] Task board / list view
- [ ] Create/edit task forms
- [ ] Optimistic UI updates

## Phase 18 — Real-time (optional stretch)

- [ ] `socket.io` basics
- [ ] Live task status updates

## Phase 19 — Deployment

- [ ] Environment variables in production
- [ ] Backend hosting (Render/Railway) + MongoDB Atlas
- [ ] Frontend hosting (Vercel/Netlify)

---

## How each session should go

1. Pick the next unchecked box.
2. Tell Cline (or paste): "Let's do Phase X, task: <task>. Follow `.clinerules`."
3. Review the code, run it, confirm it works.
4. Commit using the suggested message.
5. Save the proposed notes file into `/notes`.
6. Check the box above and move to the next one.
