// Phase 9 task 3 — pagination verification
import dotenv from "dotenv";
dotenv.config();
import mongoose from "mongoose";
import { User, Project, Task } from "./models/index.js";
import jwt from "jsonwebtoken";

const JWT_SECRET = process.env.JWT_SECRET || "dev-secret";
const PASS = "Password123!";
let pass = 0, fail = 0;
const ok = (label, cond) => { console.log(`${cond ? "PASS" : "FAIL"}: ${label}`); cond ? pass++ : fail++; };

const hash = (p) => import("bcrypt").then((b) => b.default.hash(p, 10));

const api = "http://localhost:5000";

await mongoose.connect(process.env.MONGODB_URI);
await Promise.all([User.deleteMany({}), Project.deleteMany({}), Task.deleteMany({})]);

// Create owner + project + 25 tasks
const ownerPwd = await hash(PASS);
const owner = await User.create({ name: "Owner", email: "owner@test.com", password: ownerPwd, role: "user" });
const project = await Project.create({ title: "Pag Project", description: "", owner: owner._id, members: [] });
const token = jwt.sign({ id: owner._id, role: owner.role }, JWT_SECRET, { expiresIn: "7d" });

for (let i = 1; i <= 25; i++) {
  await Task.create({ title: `Task ${String(i).padStart(2, "0")}`, description: "", project: project._id, createdBy: owner._id, status: "todo", priority: "medium" });
}
console.log("Seeded 25 tasks\n");

const get = async (path) => {
  const r = await fetch(api + path, { headers: { Authorization: `Bearer ${token}` } });
  return { status: r.status, body: await r.json() };
};

// Test 1: default pagination (no params) → page 1, limit 20
let r = await get("/tasks");
ok("default → 200", r.status === 200);
ok("default count = 20", r.body.count === 20);
ok("default total = 25", r.body.total === 25);
ok("default page = 1", r.body.page === 1);
ok("default pages = 2", r.body.pages === 2);
ok("default first task = Task 25 (newest)", r.body.tasks[0]?.title === "Task 25");

// Test 2: page 2 → remaining 5
r = await get("/tasks?page=2");
ok("page=2 count = 5", r.body.count === 5);
ok("page=2 total still 25", r.body.total === 25);
ok("page=2 page field = 2", r.body.page === 2);
ok("page=2 first = Task 05", r.body.tasks[0]?.title === "Task 05");

// Test 3: limit=10, page=3 → last page with 5
r = await get("/tasks?limit=10&page=3");
ok("limit=10 page=3 count = 5", r.body.count === 5);
ok("limit=10 page=3 pages = 3", r.body.pages === 3);
ok("limit=10 page=3 first = Task 05", r.body.tasks[0]?.title === "Task 05");

// Test 4: limit=100 (max) → all 25 on one page
r = await get("/tasks?limit=100");
ok("limit=100 count = 25", r.body.count === 25);
ok("limit=100 pages = 1", r.body.pages === 1);

// Test 5: limit=99999 → clamped to 100, still 25
r = await get("/tasks?limit=99999");
ok("limit=99999 clamped → count = 25", r.body.count === 25);

// Test 6: page=0 → clamped to 1
r = await get("/tasks?page=0");
ok("page=0 clamped → page field = 1", r.body.page === 1);

// Test 7: page=999 (beyond last) → empty page, total still 25
r = await get("/tasks?page=999");
ok("page=999 count = 0", r.body.count === 0);
ok("page=999 total still 25", r.body.total === 25);
ok("page=999 pages still 2", r.body.pages === 2);

// Test 8: non-numeric page → 400
r = await get("/tasks?page=abc");
ok("page=abc → 400", r.status === 400);

// Test 9: limit=0 → clamped to 1
r = await get("/tasks?limit=0");
ok("limit=0 clamped → count = 1", r.body.count === 1);

// Test 10: filter + pagination combined
r = await get("/tasks?status=todo&limit=5&page=2");
ok("filter+page count = 5", r.body.count === 5);
ok("filter+page total = 25", r.body.total === 25);

console.log(`\n=== ${pass}/${pass + fail} passed ===`);

// Cleanup
await Promise.all([User.deleteMany({}), Project.deleteMany({}), Task.deleteMany({})]);
await mongoose.disconnect();
process.exit(fail > 0 ? 1 : 0);
