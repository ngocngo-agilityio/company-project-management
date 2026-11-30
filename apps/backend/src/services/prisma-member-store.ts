import type { PrismaClient } from "../generated/prisma/client.js";
import type { MemberRefusal, MemberStore, StoredMember } from "../types/index.js";

const memberSelect = {
  role: true,
  user: { select: { id: true, name: true, email: true, avatarUrl: true } },
} as const;

type MemberRow = {
  role: StoredMember["role"];
  user: { id: string; name: string; email: string; avatarUrl: string | null };
};

function toMember({ role, user }: MemberRow): StoredMember {
  return { userId: user.id, name: user.name, email: user.email, avatarUrl: user.avatarUrl, role };
}

/** Several sequential queries over a pooler: allow more than Prisma's 5 s default. */
const TRANSACTION = { timeout: 15_000 } as const;

/**
 * Runs `change` inside one transaction that first locks the project row. Two requests for the same project
 * then run one after the other, so the Owner count each one reads is still true when it writes. Checks in
 * order: project, the person's membership, archived, last Owner (only when the change takes an Owner away).
 */
async function guarded<T>(
  db: PrismaClient,
  projectId: string,
  userId: string,
  takesOwnerAway: (role: StoredMember["role"]) => boolean,
  change: (tx: Parameters<Parameters<PrismaClient["$transaction"]>[0]>[0]) => Promise<T>,
): Promise<T | MemberRefusal> {
  return db.$transaction(async (tx) => {
    const [project] = await tx.$queryRaw<{ archived_at: Date | null }[]>`
      SELECT archived_at FROM "project" WHERE id = ${projectId}::uuid FOR UPDATE`;
    if (!project) return "not_found";
    const target = await tx.membership.findUnique({
      where: { projectId_userId: { projectId, userId } },
      select: { role: true },
    });
    if (!target) return "not_found";
    if (project.archived_at !== null) return "archived";
    if (takesOwnerAway(target.role)) {
      const owners = await tx.membership.count({ where: { projectId, role: "OWNER" } });
      if (owners <= 1) return "last_owner";
    }
    return change(tx);
  }, TRANSACTION);
}

export function createPrismaMemberStore(db: PrismaClient): MemberStore {
  return {
    async listMembers(projectId) {
      const project = await db.project.findUnique({ where: { id: projectId }, select: { id: true } });
      if (!project) return null;
      const rows = await db.membership.findMany({ where: { projectId }, select: memberSelect });
      return rows.map(toMember);
    },
    async findRole(projectId, userId) {
      const row = await db.membership.findUnique({
        where: { projectId_userId: { projectId, userId } },
        select: { role: true },
      });
      return row?.role ?? null;
    },
    async changeRole(projectId, userId, role) {
      const outcome = await guarded(
        db,
        projectId,
        userId,
        (current) => current === "OWNER" && role !== "OWNER",
        async (tx) => {
          const row = await tx.membership.update({
            where: { projectId_userId: { projectId, userId } },
            data: { role },
            select: memberSelect,
          });
          return toMember(row);
        },
      );
      return typeof outcome === "string" ? { result: outcome } : { result: "ok", member: outcome };
    },
    async removeMember(projectId, userId) {
      const outcome = await guarded(
        db,
        projectId,
        userId,
        (current) => current === "OWNER",
        async (tx) => {
          await tx.membership.delete({ where: { projectId_userId: { projectId, userId } } });
          return "ok" as const;
        },
      );
      return outcome;
    },
  };
}
