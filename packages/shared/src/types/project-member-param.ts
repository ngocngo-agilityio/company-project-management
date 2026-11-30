import { z } from "zod";

/** Path parameters of `PATCH` and `DELETE /api/projects/:id/members/:userId`. */
export const projectMemberParamSchema = z.object({ id: z.uuid(), userId: z.uuid() });
export type ProjectMemberParam = z.infer<typeof projectMemberParamSchema>;
