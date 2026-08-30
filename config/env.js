// config/env.js — load .env into process.env at import time.
//
// In ESM, top-level imports are evaluated BEFORE the importing module's own
// body runs — and imports run in the order listed. server.js imports this
// file FIRST, so dotenv.config() completes before config/db.js reads
// process.env.MONGODB_URI during its own module load. (CommonJS's require()
// is lazy, so dotenv.config() could safely sit before a require() call;
// ESM hoists imports, so env loading needs its own module.)
import dotenv from "dotenv";

// { quiet: true } stops dotenv v17 from printing its own banner/tips.
dotenv.config({ quiet: true });