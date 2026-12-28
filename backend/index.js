import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import app from "./app.js";
import { connectDB } from "./config/db.js";
import { env, validateEnvironment } from "./config/env.js";
import { startBlogScheduler } from "./services/blog-scheduler.service.js";

export const startServer = async () => {
  validateEnvironment();
  await connectDB();
  const server = app.listen(env.port, () => {
    console.log(`Server is running on port ${env.port}`);
  });
  const stopBlogScheduler = startBlogScheduler();
  server.once("close", stopBlogScheduler);
  return server;
};

const isEntrypoint =
  process.argv[1] &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url;

if (isEntrypoint) {
  startServer().catch((error) => {
    console.error("Failed to start server:", error.message);
    process.exitCode = 1;
  });
}
