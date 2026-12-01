import type { Role } from "@board/shared";

/**
 * The role `can()` should be asked about: `SUPER_ADMIN` when the person has the system flag (they count as Owner
 * everywhere), otherwise their role in the project, or null when they have none. Same rule as the server's `roleIn`.
 */
export function roleOf(me: { isSuperAdmin: boolean } | null | undefined, projectRole?: Role | null): Role | null {
  if (me?.isSuperAdmin) return "SUPER_ADMIN";
  return projectRole ?? null;
}
