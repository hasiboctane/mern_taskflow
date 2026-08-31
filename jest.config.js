// jest.config.js — Jest needs explicit ESM support since package.json has
// "type": "module". We run jest with --experimental-vm-modules (in the npm
// test script) and point it at our test folders per .clinerules:
//   tests/unit/        pure logic, mocked deps, no DB/network
//   tests/integration/ real Express app + supertest + mongodb-memory-server
export default {
  testEnvironment: "node",                       // we test an Express API, not a browser
  // Roots mirror the two test tiers:
  roots: ["<rootDir>/tests"],
  // Which files jest treats as tests (matches .clinerules "<source>.test.js"):
  testMatch: ["**/?(*.)+(test).js"],
  // setupFiles would load tests/setup.js but jest treats it as CommonJS
  // (outside roots). Instead: our test files import setup.js FIRST, and
  // NODE_ENV=test comes from the npm "test" script (cross-env).
  verbose: true,
};