# 12 — Production-shaped Middleware

The edge hardening a deployed API needs: security headers (helmet),
cross-origin policy (cors), abuse throttling (express-rate-limit),
battle-tested request logging (morgan), and env-driven behavior.

## 1. Security, CORS, rate limiting, logging, and env config

### The four packages (and why each beats the hand-rolled alternative)

| Package | Job | Why not hand-roll |
|---|---|---|
| **helmet** | Sets ~12 security response headers (CSP, X-Content-Type-Options, X-Frame-Options...) | Writing them by hand is error-prone and easy to get subtly wrong |
| **cors** | Controls WHICH browser origins may call the API (preflights + headers) | The manual `Access-Control-Allow-*` dance is a classic bug farm |
| **express-rate-limit** | Caps requests per IP per window (429 on excess) | Brute-force login protection needs throttle logic, not an if-statement |
| **morgan** | Standard request logging (`:method :url :status :response-time ms`) | Replaces our Phase 2 `requestLogger` — battle-tested formats, colored output |

Alternatives considered: `rate-limiter-flexible` (Redis/cluster capabale —
overkill for one process; we use the in-memory store and note Redis for a
multi-process deployment) and keeping our own logger (no — morgan gives us
standard formats, response-time, and status colors for free).

### The wiring (app.js, in order)

```js
app.use(helmet());                                    // 1. security headers
app.use(cors(corsOptions));                           // 2. allow-list origins
app.use(morgan(process.env.NODE_ENV === "production" ? "combined" : "dev"));
app.use(express.json());
app.use(apiLimiter);          // general 300 req / 10 min / IP on EVERY route
// routes...
// routes/auth.js additionally:  router.use(authLimiter)  10 req / 15 min / IP
```

Order matters: helmet FIRST (nothing responds without security headers),
cors before routes, logging before the work it measures, limiters before
the routes they protect.

### Environment-based config (config/rates.js)

The module reads `process.env` at load and branches on `NODE_ENV`:

- **morgan format**: `"dev"` (concise, colored) in development; `"combined"`
  (Apache-style, more detail) in production.
- **CORS origins**: dev hard-codes `http://localhost:5173` + `:5000`;
  production reads `CORS_ORIGIN` (comma-separated) from env — and if it's
  unset, NO cross-origin calls are allowed (fail-closed, because an
  overly-permissive CORS is a security hole).
- **Rate limits** are deliberately modest for dev sanity but still enforced.

### Gotchas

- **Pass a `status` or `message`-shaped error from a limiter.** Our limiters
  send a 429 body in the API's consistent shape (`success:false,
  error:{code:429,...}`) so even being throttled doesn't break the client's
  error parser.
- **`helmet()` takes no "permissive" shortcuts by default** — if the future
  frontend needs image embedding or similar, you'll explicitly relax a header
  rather than hoping it works.
- **CORS is about browsers.** curl / server-to-server sends no `Origin`
  header, so cors lets them through regardless of the allow-list — always
  remember authz/ownership middleware still gates the DATA.

### Verified live (10/10)

helmet headers present on a plain GET · allowed dev origin echoed in
`access-control-allow-origin` · disallowed origin gets NO allow header ·
hammering /auth/login 12× produced 10×401 then 429 (rate limit!) · general
API unaffected · error shape consistent under rate-limit pressure.

**Next phase:** Phase 13 — Testing (jest + supertest + mongodb-memory-server).