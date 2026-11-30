import type { MembershipRole } from "@board/shared";

/** One member of a project as the members routes need them. Has no Google account id on purpose. */
export interface StoredMember {
  userId: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  role: MembershipRole;
}

/**
 * Why a change was refused, in the order the store checks: `not_found` (no such project, or the person is
 * not in it), then `archived` (read-only), then `last_owner` (the project would be left without an Owner).
 */
export type MemberRefusal = "not_found" | "archived" | "last_owner";

/** The database operations the members routes need. Tests use an in-memory version; the server uses Prisma. */
export interface MemberStore {
  /** The members of a project (any order), or null when there is no such project. */
  listMembers(projectId: string): Promise<StoredMember[] | null>;
  /** The person's role in the project, or null when they are not a member (or the project does not exist). */
  findRole(projectId: string, userId: string): Promise<MembershipRole | null>;
  /**
   * Sets the role. One transaction that locks the project, so two requests at the same moment cannot both
   * take away the last Owner. Setting the role the person already has is `ok`. Nothing is written when refused.
   */
  changeRole(
    projectId: string,
    userId: string,
    role: MembershipRole,
  ): Promise<{ result: "ok"; member: StoredMember } | { result: MemberRefusal }>;
  /**
   * Deletes the membership (removal and leaving are the same). Only the membership row goes: the person
   * stays active and their name stays in history. Same transaction and refusals as `changeRole`.
   */
  removeMember(projectId: string, userId: string): Promise<"ok" | MemberRefusal>;
}
