// tests/setup.js — the .clinerules "connection setup/teardown lives here."
//
// TWO jobs:
// 1. setupFiles (runs before every test file): set NODE_ENV=test so the app
//    never behaves like dev, and we never accidentally touch real configs.
// 2. Export startTestDB / stopTestDB — integration tests call them in
//    beforeAll/afterAll. They spin up mongodb-memory-server (a REAL Mongo
//    running in-process on a random port) and connect mongoose to it. Tests
//    therefore hit a throwaway in-memory DB, NEVER your Atlas cluster.

import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";

process.env.NODE_ENV = "test";
// config/jwt.js reads JWT_SECRET at import and exits if missing — under test
// there's no .env (jest doesn't load it), so provide a dedicated test secret.
// config/db.js reads MONGODB_URI at import; the memory-server overrides it
// but a placeholder here keeps imports from hitting Atlas during load.
process.env.JWT_SECRET = "test-secret-for-jest-only";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/taskflow-test-placeholder";

let mongoServer;

/** Create the in-memory MongoDB + connect mongoose to it. */
async function startTestDB() {
  // Cache the binary across runs; .mongodb-binaries/ is gitignored.
  mongoServer = await MongoMemoryServer.create();
  const uri = mongoServer.getUri();
  await mongoose.connect(uri);
  return uri;
}

/** Drop everything + disconnect + stop the in-memory MongoDB. */
async function stopTestDB() {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  await mongoServer?.stop();
  mongoServer = null;
}

export { startTestDB, stopTestDB };