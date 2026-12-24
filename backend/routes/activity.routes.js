import { activityController } from "../controllers/resource.controllers.js";
import { createReadOnlyResourceRouter } from "./resource.routes.js";

export default createReadOnlyResourceRouter(activityController);
