// tests/integration/routes/tasks.routes.test.js
// First end-to-end test: real Express app (supertest) + real in-memory Mongo
// (mongodb-memory-server via tests/setup.js) — NEVER touches your Atlas DB.
import request from "supertest";
import mongoose from "mongoose";
// CRITICAL ORDER: import setup FIRST so NODE_ENV/JWT_SECRET are set before
// app.js (and config/jwt.js which exits without a secret) loads.
import { startTestDB, stopTestDB } from "../../setup.js";
import app from "../../../app.js";
import { User, Project, Task } from "../../../models/index.js";
import { signToken } from "../../../config/jwt.js";

describe("Tasks API (integration)", () => {
  let owner, member, strangerToken, ownerToken, project, task;

  beforeAll(async () => {
    await startTestDB(); // spin up the in-memory Mongo + connect
    owner = await User.create({ name: "Owner", email: "owner@test.com", password: "pass1234", role: "user" });
    member = await User.create({ name: "Member", email: "member@test.com", password: "pass1234", role: "user" });
    const stranger = await User.create({ name: "Stranger", email: "stranger@test.com", password: "pass1234", role: "user" });
    project = await Project.create({ title: "Test proj", owner: owner._id, members: [member._id] });
    task = await Task.create({ title: "First", project: project._id, createdBy: owner._id });

    // Issued tokens: use the real signToken so this tests the real JWT path.
    ownerToken = signToken(owner);
    strangerToken = signToken(stranger);
  });

  afterAll(async () => {
    await stopTestDB();
  });

  afterEach(async () => {
    // Clean any docs created during the test, keep the seeded ones intact.
    await Task.deleteMany({ _id: { $ne: task?._id } });
    await Project.updateMany({}, { $pull: { members: { $in: [owner?._id] } } });
  });

  it("rejects unauthenticated requests", async () => {
    const res = await request(app).get("/tasks");
    expect(res.status).toBe(401);
    expect(res.body.error.message).toBe("No token provided");
  });

  it("list: owner sees their project's task", async () => {
    const res = await request(app).get("/tasks").set("Authorization", `Bearer ${ownerToken}`);
    expect(res.status).toBe(200);
    expect(res.body.count).toBeGreaterThan(0);
    expect(res.body.tasks.some((t) => String(t._id) === String(task._id))).toBe(true);
  });

  it("list: stranger sees nothing (membership scope)", async () => {
    const res = await request(app).get("/tasks").set("Authorization", `Bearer ${strangerToken}`);
    expect(res.status).toBe(200);
    expect(res.body.count).toBe(0);
  });

  it("create: creates a task in the project (201)", async () => {
    const res = await request(app)
      .post("/tasks")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ title: "Created via supertest", project: String(project._id) });
    expect(res.status).toBe(201);
    expect(res.body.title).toBe("Created via supertest");
    expect(String(res.body.project)).toBe(String(project._id));
    // createdBy comes from the token, not the body — AND is populated by
    // Phase 10, so it's an object {name,email} now, not a raw ObjectId.
    expect(res.body.createdBy).toMatchObject({ name: "Owner", email: "owner@test.com" });
  });

  it("get by id: owner can read (200)", async () => {
    const res = await request(app).get(`/tasks/${task._id}`).set("Authorization", `Bearer ${ownerToken}`);
    expect(res.status).toBe(200);
    expect(res.body.title).toBe("First");
  });

  it("update: owner patches the title (200)", async () => {
    const res = await request(app)
      .patch(`/tasks/${task._id}`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ title: "Renamed" });
    expect(res.status).toBe(200);
    expect(res.body.title).toBe("Renamed");
  });

  it("delete: owner deletes the task (200)", async () => {
    const res = await request(app).delete(`/tasks/${task._id}`).set("Authorization", `Bearer ${ownerToken}`);
    expect(res.status).toBe(200);
    expect(res.body.message).toContain("deleted");
    const gone = await Task.findById(task._id);
    expect(gone).toBeNull();
  });

  it("membership: non-member stranger gets 404 on a task that exists", async () => {
    const res = await request(app).get(`/tasks/${task._id}`).set("Authorization", `Bearer ${strangerToken}`);
    expect(res.status).toBe(404); // existence privacy
  });

  it("validation: missing title -> 400 with consistent error shape", async () => {
    const res = await request(app)
      .post("/tasks")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ project: String(project._id) });
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe(400);
  });

  it("not found: unknown task id -> 404", async () => {
    const bogus = new mongoose.Types.ObjectId();
    const res = await request(app).get(`/tasks/${bogus}`).set("Authorization", `Bearer ${ownerToken}`);
    expect(res.status).toBe(404);
  });
});