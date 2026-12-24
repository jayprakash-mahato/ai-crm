export function taskDateKey(value) {
  if (!value) return null;
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(String(value));
  if (match) return match[1];

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

export function localDateKey(date = new Date()) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

export function taskDateForDisplay(value) {
  const key = taskDateKey(value);
  if (!key) return null;
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, month - 1, day);
}

export function isTaskOverdue(task, today = localDateKey()) {
  const dueDate = taskDateKey(task.dueDate);
  return Boolean(
    dueDate &&
      dueDate < today &&
      task.status !== "Completed" &&
      task.status !== "Cancelled",
  );
}

export function getTaskGroup(task, today = localDateKey()) {
  if (task.status === "Completed") return "completed";
  if (task.status === "Cancelled") return "cancelled";
  const dueDate = taskDateKey(task.dueDate);
  if (!dueDate) return "nodate";
  if (dueDate < today) return "overdue";
  if (dueDate === today) return "today";
  return "upcoming";
}

export function getTaskCompletion(tasks) {
  const activeTasks = tasks.filter((task) => task.status !== "Cancelled");
  const completed = activeTasks.filter(
    (task) => task.status === "Completed",
  ).length;
  return {
    completed,
    total: activeTasks.length,
    percent: activeTasks.length
      ? Math.round((completed / activeTasks.length) * 100)
      : 0,
  };
}
