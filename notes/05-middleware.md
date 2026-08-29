# 05 — Middleware: `(req, res, next)` and `app.use`

Covers: what middleware is, the `next()` contract, `app.use` vs
`app.get`, order of execution, and `res.locals`.

## 1. Middleware is just functions in a chain

Every request walks a chain of functions registered with `app.use`
(global) or `app.get/app.post` (route). The ones we already wrote
for routes WERE middleware — item 4 just gives the pattern a name and
its third argument, `next`.

## 2. THE middleware contract: `(req, res, next)`

```js
const mw = (req, res, next) => {
  // do something (log, parse, check auth)
  next(); // hand control to the NEXT function in the chain
};
```

A middleware MUST EITHER call `next()`, OR end the response (send/json).
Forget `next()` → the request hangs forever (until Express times out).

## 3. `app.use` vs `app.get`

- `app.use(fn)` — runs on EVERY request (all paths, all methods).
- `app.get(path, fn)` — runs only on matching method + path.
- `app.get`/`app.post` are just middleware getters — the handler IS
  middleware, it just usually ends the response instead of calling next.

## 4. Order matters

Middleware runs in the order it's `use`d. That's WHY
`app.use(express.json())` MUST appear before any route that reads
`req.body` — for the body to be parsed by the time the route runs.

## 5. Passing data down: `res.locals`

```js
// middleware
res.locals.user = user;
next();
// route later
req.locals.user // the same object
```

`res.locals` is a per-request object shared along the chain — the
idiomatic way to hand data from middleware to a route.

Gotchas:
- Forgetting `next()` = hung request (the #1 beginner bug).
- Register global middleware at the TOP of the file, before routes.
- `console.log` in middleware logs EVERY request — perfect for learning,
  but that's what `morgan` automates in Phase 12.

**Next up:** `express.json()` — the middleware that automates our
hand-rolled body parsing from item 3.