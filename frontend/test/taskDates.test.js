import assert from "node:assert/strict";
import test from "node:test";
import {
  getTaskCompletion,
  getTaskGroup,
  isTaskOverdue,
  localDateKey,
  taskDateKey,
  taskDateForDisplay,
} from "../src/lib/taskDates.js";

test("date-only values remain the same calendar day across UTC serialization", () => {
  assert.equal(taskDateKey("2026-12-24"), "2026-12-24");
  assert.equal(
    taskDateKey("2026-12-24T00:00:00.000Z"),
    "2026-12-24",
  );
  assert.equal(taskDateForDisplay("2026-12-24T00:00:00.000Z").getDate(), 24);
  assert.equal(localDateKey(new Date(2026, 11, 24, 23, 59)), "2026-12-24");
});

test("overdue detection compares local calendar dates and ignores closed tasks", () => {
  const today = "2026-12-24";
  assert.equal(
    isTaskOverdue({ dueDate: "2026-12-23T00:00:00.000Z", status: "Open" }, today),
    true,
  );
  assert.equal(
    isTaskOverdue({ dueDate: "2026-12-24", status: "In Progress" }, today),
    false,
  );
  assert.equal(
    isTaskOverdue({ dueDate: "2026-12-23", status: "Completed" }, today),
    false,
  );
  assert.equal(
    isTaskOverdue({ dueDate: "2026-12-23", status: "Cancelled" }, today),
    false,
  );
  assert.equal(
    getTaskGroup({ dueDate: "2026-12-25", status: "Open" }, today),
    "upcoming",
  );
});

test("completion progress excludes cancelled tasks and handles an empty list", () => {
  assert.deepEqual(
    getTaskCompletion([
      { status: "Completed" },
      { status: "Open" },
      { status: "Cancelled" },
    ]),
    { completed: 1, total: 2, percent: 50 },
  );
  assert.deepEqual(getTaskCompletion([]), {
    completed: 0,
    total: 0,
    percent: 0,
  });
});
