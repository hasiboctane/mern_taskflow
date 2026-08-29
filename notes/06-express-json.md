# 06 — `express.json()`: body parsing done for you

Covers: what express.json() does, how it replaces hand-rolled parsing,
what a middleware takes over, and the error-handling gap it reveals.

## 1. What express.json() actually does

It's a built-in Express middleware. It reads the request stream, parses
the JSON body (when Content-Type: application/json), and attaches the
result to `req.body`. ONE line replaces the ~25-line manual parser:

```js
app.use(express.json());          // BEFORE routes
// route handler:  const { title } = req.body ?? {};
```

Behaves like our hand-rolled version from notes/04, but it's
battle-tested (handles big payloads, encodings, limits) and used by
millions of apps.

## 2. Why it must be registered before routes

Middleware runs in registration order (notes/05). Routes read `req.body`
— so the parser must run first or `req.body` is undefined.

## 3. Malformed JSON — the error-handling gap ⚠️

On bad JSON, body-parser doesn't just 400 your route. It calls
`next(err)`, which sends the error to Express's ERROR-HANDLING middleware
— and we don't have one yet (that's Phase 6), so Express's default
handler renders an HTML stack-trace page in dev mode.

That's why a truly consistent JSON API error shape is a Phase 6 item.

## 4. What express.json() does NOT do

- It does NOT validate — checking types/required fields is still ours.
- It does NOT parse `text/plain` or `application/x-www-form-urlencoded`
  (those need `express.text()` or `express.urlencoded()`).

Gotchas:
- Malformed JSON → error-handler path, not your route — expect the
  400 status but HTML body until Phase 6.
- `req.body` on a GET is undefined — bodies only make sense for
  POST/PUT/PATCH.
- Don't re-add manual `req.on("data")` parsing now that express.json()
  exists — you'd risk double-reading the stream.

**Next up:** Phase 3 — MongoDB Connection 🍃