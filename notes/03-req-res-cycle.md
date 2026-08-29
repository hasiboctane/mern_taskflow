# 03 — The Request/Response Cycle and `req`/`res`

Covers: what `req` and `res` actually are, route params (`:id`),
query strings, string conversions, and status codes.

## 1. One request in, one response out

Every HTTP request an Express app receives gets its OWN pair of objects:
`req` (everything the client sent) and `res` (your handle for the reply).
The route handler receives both.

## 2. `req.params` — route params

```js
// path: /users/:id   — the :id is a named wildcard
app.get("/users/:id", (req, res) => {
  req.params.id; // "42" if the URL was /users/42
});
```

Params are ALWAYS strings — "42" not 42. That's why `/users/:id`
needs `Number(req.params.id)` before math, and why "abc" is a 400.

## 3. `req.query` — query strings

`/search?q=express&limit=5` arrives as `{ q: "express", limit: "5" }`
— again, all strings. The ? is never part of the path.

```js
const limit = Number(req.query.limit) || 10; // default when missing/invalid
```

## 4. `res.send` vs `res.json` vs `res.status`

```js
res.send("hi");                          // string
res.json({ ok: true });                  // JSON + Content-Type: application/json
res.status(400).json({ error: "bad" });  // set code AND send body
```

`res.status(...)` returns `res`, so you can chain `.json()` onto it.

## 5. Status codes — the response's meaning

- `2xx` = success (200 OK, 201 Created)
- `4xx` = the CLIENT made a mistake (400 bad request, 404 not found,
  401 unauthorized) — these are your validation errors
- `5xx` = the SERVER broke (500 internal) — exceptions/bugs

## 6. `req.get()` and friends

`req.get("user-agent")` reads one named header; `req.method` is the
HTTP verb; `req.ip` is the client's address (::1 = local IPv6).

Gotchas:
- Test numeric-looking params/query with `Number()` or a regex BEFORE
  doing math — never trust a URL string.
- An unhandled error in a route → Express falls through to its default
  500 handler. Later (Phase 6) we replace that with our own.
- The `:id` param matches one path segment only — `/users/42/extra`
  won't hit `/users/:id`.

**Next up:** routing basics — `POST`, method handling, more route
patterns (the next Phase 2 checkbox).