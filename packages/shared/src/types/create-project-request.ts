import { z } from "zod";
import { projectNameSchema } from "./project-name.js";

/** Body of `POST /api/projects`: the name and the person who will be its Owner. */
export const createProjectRequestSchema = z.object({
  name: projectNameSchema,
  ownerId: z.uuid(),
});
export type CreateProjectRequest = z.infer<typeof createProjectRequestSchema>;
