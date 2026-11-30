import { z } from "zod";
import { MEMBERSHIP_ROLES } from "../constants/roles.js";

/** One member of a project. Never carries the Google account id. Also the answer of `PATCH .../members/:userId`. */
export const projectMemberSchema = z.object({
  userId: z.uuid(),
  name: z.string(),
  email: z.string(),
  avatarUrl: z.string().nullable(),
  role: z.enum(MEMBERSHIP_ROLES),
});
export type ProjectMember = z.infer<typeof projectMemberSchema>;
