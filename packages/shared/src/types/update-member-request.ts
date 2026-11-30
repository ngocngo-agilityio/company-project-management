import { z } from "zod";
import { MEMBERSHIP_ROLES } from "../constants/roles.js";

/** Body of `PATCH /api/projects/:id/members/:userId`. `SUPER_ADMIN` is a system flag and cannot be assigned. */
export const updateMemberRequestSchema = z.object({ role: z.enum(MEMBERSHIP_ROLES) });
export type UpdateMemberRequest = z.infer<typeof updateMemberRequestSchema>;
