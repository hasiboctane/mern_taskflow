// config/db.js — owning the MongoDB connection, in ONE place.
// Why a separate file? server.js stays the entry point, app.js handles
// routes — and this file alone knows how to talk to the database. Any
// other module who needs to connect can just call connectDB().

const mongoose = require("mongoose");

// A reusable place for the connection string. We read it from process.env
// (populated by dotenv in server.js). No hardcoded credentials here.
const MONGO_URI = process.env.MONGODB_URI;
if (!MONGO_URI) {
  console.error("FATAL: MONGODB_URI is not set in .env — can't connect to MongoDB.");
  process.exit(1);
}

// Total number of failed attempts before we give up (retry basics).
const MAX_RETRIES = 3;
let retries = 0;

/**
 * Connect to MongoDB.
 * - Every .connect() call is idempotent: if already connected, it's a no-op.
 * - On failure we wait 2s and try again, up to MAX_RETRIES. After that we
 *   exit — a running server with no database is a lie that would serve
 *   500s a moment after boot, so better to fail loudly and fast.
 */
async function connectDB() {
  try {
    // The connection options are largely the defaults Mongoose 8+ already
    // uses; we set a short serverSelectionTimeoutMS so a typo'd URI or
    // unreachable Atlas cluster fails fast instead of hanging for a minute.
    const conn = await mongoose.connect(MONGO_URI, {
      serverSelectionTimeoutMS: 5000,
    });
    console.log(`MongoDB connected: ${conn.connection.host}`);

    // Reset the retry counter on every successful connect (so a later
    // transient drop can this time still use all MAX_RETRIES attempts).
    retries = 0;
    return conn;
  } catch (err) {
    retries += 1;
    console.error(`MongoDB connection attempt ${retries} failed: ${err.message}`);

    if (retries < MAX_RETRIES) {
      console.log(`Retrying in 2s... (attempt ${retries + 1}/${MAX_RETRIES})`);
      // setTimeout + recursion = a tiny retry loop. We AWAIT a promise so
      // connectDB stays async; recursion re-uses the same function.
      await new Promise((resolve) => setTimeout(resolve, 2000));
      return connectDB();
    }

    console.error(`Giving up after ${MAX_RETRIES} attempts.`);
    process.exit(1);
  }
}

/**
 * Disconnect from MongoDB — used for a clean Ctrl+C shutdown.
 * Lets the driver flush pending writes and close the socket gracefully,
 * instead of just killing the process mid-write.
 */
async function disconnectDB() {
  await mongoose.disconnect();
  console.log("MongoDB disconnected.");
}

module.exports = { connectDB, disconnectDB };