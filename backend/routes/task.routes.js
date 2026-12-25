import { taskController } from "../controllers/resource.controllers.js";
import { createResourceRouter } from "./resource.routes.js";

export default createResourceRouter(taskController, { ownerOnly: true });
