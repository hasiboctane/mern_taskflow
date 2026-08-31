# TaskFlow

A Trello/Asana-style task & project manager, built step by step to learn the
MERN stack (MongoDB, Express, React, Node.js).

> **Status:** Phase 12 — production-shaped middleware. Helmet security headers,
> env-aware CORS allow-list, express-rate-limit (strict on /auth), and morgan
> logging replace the hand-rolled Phase 2 middleware. All Phases 3–11 (Mongo,
> auth, authorization, querying, relationships, uploads) complete.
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

3. Start the dev server:

   ```bash
   npm run dev
   ```

## Available scripts

| Script | Command        | What it does                                                    |
| ------ | -------------- | --------------------------------------------------------------- |
| `dev`  | `npm run dev`  | Starts the server with nodemon (auto-restart on file changes)   |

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
```