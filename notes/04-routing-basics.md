# 04 — Routing Basics: GET, POST, params, query

Covers: how Express routes by method+path, the in-memory store pattern,
request body streams, status codes for create/find, and validation.

## 1. Routing = method + path

Express matches on BOTH the HTTP verb and the path:
- `app.get("/tasks", ...)` vs `app.post("/tasks", ...)` — same path,
  different verb, different handler.
- Route params (`/:id`) match one segment; query strings (`?q=...`)
  are parsed into `req.query`.

## 2. The in-memory store pattern

```js
const tasks = [];
let nextId = 1;
app.post("/tasks", (req, res) => { ... tasks.push({ id: nextId++, ... }); });
```

Live in RAM — survives between requests, resets on restart. That
reset pain is exactly what MongoDB solves in Phase 3/4.

## 3. Reading a request body by hand

```js
req.on("data", (chunk) => { raw += chunk; });
req.on("end", () => { /* JSON.parse(raw) */ });
```

`req` is a readable stream; data arrives in chunks. `res.send`/`res.json`
for the reply. We'll see `express.json()` automate ALL of this next.

## 4. Status codes to use

- `201 Created` — successful POST (resource made)
- `400 Bad Request` — client sent malformed/missing data (validation)
- `404 Not Found` — resource doesn't exist

## 5. Validate before storing

Never trust a URL/body string. Check `typeof data.title === "string"`
BEFORE touching the store, and answer with a clear 400 message.

Gotchas:
- `req.params.id` is a STRING — `Number()` it before comparing to ids.
- POST bodies that aren't JSON → your `JSON.parse` throws → 400.
- A 404 for a missing resource is normal API behavior, not a crash.

**Next up:** middleware — `app.use`, order of execution