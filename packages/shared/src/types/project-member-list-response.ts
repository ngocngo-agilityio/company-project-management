import { z } from "zod";
import { projectMemberSchema } from "./project-member.js";

/** Response of `GET /api/projects/:id/members`: Owners first, then Members, then Observers; each group by name. */
export const projectMemberListResponseSchema = z.object({ members: z.array(projectMemberSchema) });
export type ProjectMemberListResponse = z.infer<typeof projectMemberListResponseSchema>;
