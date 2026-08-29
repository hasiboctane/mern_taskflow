# 07 — MongoDB + Mongoose: connection handling

Covers: what MongoDB/Mongoose are, the URI env-var pattern,
connect-before-listen, connection events, retry, graceful shutdown.

## 1. MongoDB vs Mongoose

- MongoDB — the document database. Stores JSON-like "documents" in
  collections. We use Atlas (managed cloud).
- Mongoose — the ODM (Object-Document Mapper) between Node and MongoDB.
  Gives schemas, `Model.create()`, `Model.find()`, etc. instead of raw
  driver commands.

## 2. The connection string (URI) + dotenv

Mongoose connects with a URI like
`mongodb+srv://user:pass@cluster.mongodb.net/dbname`. We keep it in
`.env` (real) / `.env.example` (placeholder) and read it with
`process.env.MONGODB_URI` — never hardcode credentials.

## 3. connect-before-listen (fail fast)

```js
await connectDB();
app.listen(PORT, ...);
```
Starting the HTTP server without a DB would serve 500s immediately —
so connect first, exit loudly if it fails.

## 4. Connection events + retry

Mongoose emits `connected`, `error`, `disconnected`. We retry a few
times on transient failures (network blip, Atlas failover) with a small
delay, then exit — a DB-less server is worse than no server.

## 5. Graceful shutdown

```js
server.close(async () => { await disconnectDB(); process.exit(0); });
```
On Ctrl+C/SIGTERM, stop accepting connections and flush writes before
exiting. Lets the driver finish in-flight writes instead of killing mid-write.

Gotchas:
- `mongoose.connect()` is idempotent — safe to call again.
- A typo'd URI name/timeout → `serverSelectionTimeoutMS` makes it fail fast.
- In-memory `tasks[]` (our Phase 2 stand-in) now has a real replacement.
- `.env` (real) vs `.env.example` (template) — keep secrets gitignored.

**Next up:** Phase 4 — Mongoose schemas/models (`User`, `Project`, `Task`, `Comment`)