import { Activity } from "../models/Activity.js";

export const recordActivity = (event) => Activity.create(event);
