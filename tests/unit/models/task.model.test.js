// tests/unit/models/task.model.test.js
// PURE unit test: no DB, no network. Mongoose schema validation runs
// in-memory via validateSync() — this tests the Task schema's rules.
import { Task } from "../../../models/index.js";

describe("Task model validation (unit)", () => {
  it("accepts a valid task", () => {
    const t = new Task({
      title: "Valid",
      project: "507f1f77bcf86cd799439011",
      createdBy: "507f1f77bcf86cd799439011",
    });
    expect(t.validateSync()).toBeUndefined();
  });

  it("requires a title", () => {
    const t = new Task({ project: "507f1f77bcf86cd799439011" });
    const err = t.validateSync();
    expect(err).toBeDefined();
    expect(err.errors.title.message).toBe("Please add a task title");
  });

  it("requires a project", () => {
    const t = new Task({ title: "No project" });
    const err = t.validateSync();
    expect(err.errors.project.message).toContain("must belong to a project");
  });

  it("rejects an invalid status enum", () => {
    const t = new Task({ title: "Bad", status: "backlog" });
    const err = t.validateSync();
    expect(err.errors.status.message).toContain("backlog");
  });

  it("rejects an invalid priority enum", () => {
    const t = new Task({ title: "Bad", priority: "urgent" });
    const err = t.validateSync();
    expect(err.errors.priority.message).toContain("urgent");
  });

  it("defaults status/priority to todo/medium", () => {
    const t = new Task({ title: "Defaults", project: "507f1f77bcf86cd799439011", createdBy: "507f1f77bcf86cd799439011" });
    expect(t.status).toBe("todo");
    expect(t.priority).toBe("medium");
  });

  it("requires a createdBy (Phase 8 ownership)", () => {
    const t = new Task({ title: "No owner", project: "507f1f77bcf86cd799439011" });
    const err = t.validateSync();
    expect(err.errors.createdBy.message).toBe("A task must have a creator");
  });
});