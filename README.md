# TaskFlow

A Trello/Asana-style task & project manager, built step by step to learn the
MERN stack (MongoDB, Express, React, Node.js).

> **Status:** Phase 14 — React frontend initialized. A Vite + React 19 app in
> `client/` (dev server on :5173) now pairs with the fully-built Express API
> on :5000. Phase 15 (API integration) connects them.
> See `PROJECT-ROADMAP.md`.

## Prerequisites

- Node.js 18+ (developed on Node v25.0.0)
- npm

## Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create your environment file from the template and fill in real values:

   ```bash
   cp .env.example .env            # macOS / Linux
   Copy-Item .env.example .env     # Windows PowerShell
   ```

3. Start the backend dev server (Express API on http://localhost:5000):

   ```bash
   npm run dev
   ```

4. In a **second terminal**, start the frontend dev server (React on http://localhost:5173):

   ```bash
   cd client
   npm install      # first time only — installs the frontend's own deps
   npm run dev
   ```

## Available scripts

| Script | Command                | What it does                                                    |
| ------ | ---------------------- | --------------------------------------------------------------- |
| `dev`  | `npm run dev`          | Starts the Express server with nodemon (auto-restart)           |
| `test` | `npm test`             | Runs the jest + supertest suite (in-memory Mongo, never Atlas)  |
| *client* `dev` | `cd client && npm run dev` | Starts the Vite React dev server (hot reload)             |
| *client* `build` | `cd client && npm run build` | Builds the frontend to `client/dist/` for production      |

## Required environment variables

| Variable    | Required | Description                          |
| ----------- | -------- | ------------------------------------ |
| `NODE_ENV`  | no       | `development` or `production`        |
| `PORT`      | no       | Port the HTTP server listens on      |
| `MONGODB_USERNAME` | once MongoDB is wired (Phase 3) | Database user for MongoDB Atlas |
| `MONGODB_PASSWORD` | once MongoDB is wired (Phase 3) | Database password for MongoDB Atlas |
| `MONGODB_URI` | once MongoDB is wired (Phase 3) | Full Atlas connection string (usually embeds user/pass, ends with `/taskflow`) |
| `JWT_SECRET` | once auth is wired (Phase 7) | Long random secret used to sign/verify JWTs |
| `CORS_ORIGIN` | only in production (Phase 12) | Comma-separated URLs allowed to call the API (blank in prod = all blocked) |

## Folder structure

```
routes/        Route definitions (URL → controller)
controllers/   Business logic per resource
models/        Mongoose schemas
middleware/    Reusable request handlers (auth, errors, validation)
config/        App configuration (env, database connection)
client/        React frontend (own npm project — Vite + React 19)
```