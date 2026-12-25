import { once } from "node:events";
import { leadController } from "./resource.controllers.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const COLUMNS = [
  ["Name", "name"],
  ["Email", "email"],
  ["Phone", "phone"],
  ["Company", "company"],
  ["Job Title", "title"],
  ["Stage", "status"],
  ["Priority", "priority"],
  ["Source", "source"],
  ["Estimated Value", "value"],
  ["Description", "notes"],
  ["Assigned To", "assignedTo"],
  ["Created At", "createdAt"],
  ["Updated At", "updatedAt"],
];

export const csvCell = (value) => {
  const text =
    value instanceof Date
      ? value.toISOString()
      : value === null || value === undefined
        ? ""
        : String(value);
  const safeText = /^[\s\u0000-\u001f]*[=+\-@]/.test(text)
    ? `'${text}`
    : text;
  return `"${safeText.replace(/"/g, '""')}"`;
};

export const exportLeadsCsv = asyncHandler(async (req, res) => {
  const cursor = leadController.findCursor({
    ownerId: req.ownerId,
    query: req.query,
  });
  const date = new Date().toISOString().slice(0, 10);

  res.status(200);
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="leads-${date}.csv"`,
  );
  res.write(`\uFEFF${COLUMNS.map(([label]) => csvCell(label)).join(",")}\r\n`);

  try {
    for await (const lead of cursor) {
      const row = COLUMNS.map(([, field]) => csvCell(lead[field])).join(",");
      if (!res.write(`${row}\r\n`)) await once(res, "drain");
    }
    res.end();
  } finally {
    await cursor.close();
  }
});
