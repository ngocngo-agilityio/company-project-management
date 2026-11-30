import { z } from "zod";
import { projectNameSchema } from "./project-name.js";

/** Body of `PATCH /api/projects/:id`: the new name. Super Admin only. */
export const updateProjectRequestSchema = z.object({
  name: projectNameSchema,
});
export type UpdateProjectRequest = z.infer<typeof updateProjectRequestSchema>;
