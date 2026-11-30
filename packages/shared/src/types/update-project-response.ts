import { z } from "zod";

/** Response of `PATCH /api/projects/:id`: the project id and its name after the change. */
export const updateProjectResponseSchema = z.object({
  id: z.uuid(),
  name: z.string(),
});
export type UpdateProjectResponse = z.infer<typeof updateProjectResponseSchema>;
