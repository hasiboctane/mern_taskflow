# 02 — Express Basics: app, server, and first route

Covers: what Express actually does (wraps Node's `http`), the
`app.js` vs `server.js` split, `app.get()` + `res.send()`,
`app.listen()`, and the `PORT` env-var pattern.

## 1. What Express is

Phase 0 built a raw server with Node's `http` module:
`createServer((req, res) => ...)` and hand-written path checks.
Express is a framework layered on that same module that gives you
routing, middleware, body parsing, and helpers (`res.send`, later
`res.json`) out of the box.

## 2. app.js vs server.js — build vs run

```js
// app.js — creates the app, exports it, opens NO port
const express = require("express");
const app = express();
app.get("/", (req, res) => res.send("Hello TaskFlow!"));
module.exports = app;

// server.js — the entry point, owns the port
require("dotenv").config({ quiet: true });
const app = require("./app");
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Listening on ${PORT}`));
```

Why split? A test file can `require("./app")` and send fake requests
through it (supertest, Phase 13) without opening a real network port.
Also keeps "how the app behaves" separate from "where it runs".

## 3. `app.get(path, handler)`

First arg: URL path (`"/"`). Second: a function called on every
matching request, receiving `req` (the request) and `res` (the
response). `res.send()` writes a response and ends it.

## 4. `app.listen(port, callback)`

Starts the HTTP server. The callback runs after the port is open —
that's why the startup log reliably appears only once the server is
really listening.

## 5. `PORT` from environment

`process.env.PORT || 5000` uses `.env`'s `PORT` when present, else
defaults to 5000. Same pattern connects to `NODE_ENV` (shows
`development` vs `production` in the log).

## 6. Express 5 vs 4 (heads-up)

`npm install express` now installs Express 5. Most tutorials are v4.
Core syntax (`app.get`, `res.send`, `app.listen`) is identical; the
differences (routing syntax, async error handling) only show up later.

Gotchas:
- Port busy → `EADDRINUSE` error. Pick a free port or kill the other
  process.
- `dotenv` v17 prints its own banner — pass `{ quiet: true }` to
  `config()`.
- Keep `require("dotenv").config()` in `server.js` only; it's a
  startup concern, not an app concern.

**Next up:** routing basics (route params, query strings) — the next
Phase 2 checkbox.