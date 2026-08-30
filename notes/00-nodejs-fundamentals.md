# 00 — Node.js Fundamentals

Covers: module system, `fs`, `path`, `os`, `process`, `events`, `http`.
No npm packages needed for any of this — it's all Node core.

## 1. Modules (CommonJS)

Every file in Node is its own module. You expose things with
`module.exports` and pull them in with `require`.

```js
// math.js
function add(a, b) {
    return a + b;
}
module.exports = { add };

// app.js
const { add } = require("./math");
console.log(add(2, 3)); // 5
```

This project used CommonJS for the early learning phases (0-3) to keep
the module system itself simple while everything else was new, then
switched to ES Modules (`import`/`export`) once the basics were solid —
see the notes file for that migration for why and what changed.

## 2. `fs` — File System

```js
const fs = require("fs");

// Sync (blocks the event loop — avoid in servers)
const data = fs.readFileSync("notes.txt", "utf-8");

// Async, callback-style (classic Node pattern)
fs.readFile("notes.txt", "utf-8", (err, data) => {
    if (err) throw err;
    console.log(data);
});

// Async, Promise-based (preferred in modern code)
const fsp = require("fs/promises");
async function read() {
    const data = await fsp.readFile("notes.txt", "utf-8");
    console.log(data);
}
```

Gotcha: sync methods block the entire Node process — fine for one-off
scripts, never for an Express server handling multiple requests.

## 3. `path` — Path Handling

```js
const path = require("path");

path.join(__dirname, "notes", "file.txt"); // OS-safe path joining
path.resolve("notes/file.txt"); // absolute path from cwd
path.extname("file.txt"); // '.txt'
path.basename("/a/b/file.txt"); // 'file.txt'
```

Gotcha: always use `path.join`/`path.resolve` instead of string
concatenation — Windows uses `\`, macOS/Linux use `/`.

## 4. `os` — Operating System Info

```js
const os = require("os");

os.platform(); // 'win32' | 'darwin' | 'linux'
os.cpus().length; // number of logical cores
os.freemem(); // free memory in bytes
os.homedir(); // user's home directory
```

Useful for environment-aware scripts, rarely used directly in web app
code, but good for understanding what Node can see about the machine.

## 5. `process` — The Running Program

```js
process.argv; // command-line arguments
process.env.NODE_ENV; // environment variables (this is how .env values
// get read once dotenv loads them)
process.exit(1); // exit with a non-zero (error) code
```

This is how Express apps read `PORT`, `MONGO_URI`, etc. from `.env` later.

## 6. `events` — EventEmitter

Node's core async pattern: emit an event, listen for it elsewhere.

```js
const EventEmitter = require("events");
const emitter = new EventEmitter();

emitter.on("userCreated", (user) => {
    console.log(`Welcome, ${user.name}`);
});

emitter.emit("userCreated", { name: "Alex" });
```

This matters later: a lot of Node internals (streams, HTTP servers) are
built on top of `EventEmitter`.

## 7. `http` — Raw Server (before Express)

```js
const http = require("http");

const server = http.createServer((req, res) => {
    res.writeHead(200, { "Content-Type": "text/plain" });
    res.end("Hello from raw Node!");
});

server.listen(3000, () => console.log("Listening on 3000"));
```

Worth building once by hand — it makes it obvious what Express is
actually doing for you: routing, body parsing, middleware chaining, all
the things you'd otherwise hand-roll on top of this.

---

**Next up:** `01-express-basics.md` (once Phase 2 starts) will cover
what Express adds on top of the raw `http` module.
