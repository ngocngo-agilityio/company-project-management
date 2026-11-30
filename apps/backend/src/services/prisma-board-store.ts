import { can, DEFAULT_LISTS, positionBetween, type Action } from "@board/shared";
import type { Prisma, PrismaClient } from "../generated/prisma/client.js";
import type { BoardGuard, BoardRefusal, BoardStore, ListChange, StoredBoard, StoredList } from "../types/index.js";

/** Several sequential queries over a pooler: allow more than Prisma's 5 s default. */
const TRANSACTION = { timeout: 15_000 } as const;

type Tx = Prisma.TransactionClient;

const listSelect = {
  id: true,
  boardId: true,
  name: true,
  position: true,
  isFinished: true,
  archivedAt: true,
} as const;

type ListRow = Omit<StoredList, "position"> & { position: Prisma.Decimal };

function toList(row: ListRow): StoredList {
  return { ...row, position: Number(row.position) };
}

/**
 * Locks the project row, so two requests for the same project run one after the other and what one reads
 * (the largest position, the Finished lists) is still true when it writes. Returns null when there is no
 * such project, otherwise whether it is archived.
 */
async function lockProject(tx: Tx, projectId: string): Promise<{ archived: boolean } | null> {
  const [project] = await tx.$queryRaw<{ archived_at: Date | null }[]>`
    SELECT archived_at FROM "project" WHERE id = ${projectId}::uuid FOR UPDATE`;
  return project ? { archived: project.archived_at !== null } : null;
}

/**
 * Checks again, under the project lock, that the caller still has the role the route saw: a demotion or
 * removal that committed in between must not let this write through. Null means allowed.
 */
async function recheck(tx: Tx, projectId: string, guard: BoardGuard | undefined): Promise<BoardRefusal | null> {
  if (!guard || guard.isSuperAdmin) return null;
  const row = await tx.membership.findUnique({
    where: { projectId_userId: { projectId, userId: guard.userId } },
    select: { role: true },
  });
  if (!row) return "not_found";
  return can(row.role, guard.action satisfies Action) ? null : "forbidden";
}

/** Renumbers the lists of a board 1, 2, 3... in their current order, archived ones included. */
async function renumber(tx: Tx, boardId: string): Promise<void> {
  // One statement, so a big board does not cost one round trip per list while the project is locked.
  await tx.$executeRaw`
    UPDATE "list" AS l SET "position" = r.n, "updated_at" = now()
    FROM (
      SELECT id, row_number() OVER (ORDER BY "position" ASC, id ASC) AS n
      FROM "list" WHERE board_id = ${boardId}::uuid
    ) AS r
    WHERE l.id = r.id`;
}

/**
 * The positions of the neighbours of a drop spot, or null when they are not valid: they must be other active
 * lists of the same board, next to each other (in order) among the board's other active lists, with a null
 * side meaning the very start or end.
 */
async function neighbourPositions(
  tx: Tx,
  list: { id: string; boardId: string },
  move: { prevId: string | null; nextId: string | null },
): Promise<{ prev: number | null; next: number | null } | null> {
  const others = await tx.list.findMany({
    where: { boardId: list.boardId, archivedAt: null, id: { not: list.id } },
    orderBy: [{ position: "asc" }, { id: "asc" }],
    select: { id: true, position: true },
  });
  const indexOf = (id: string | null) => (id === null ? null : others.findIndex((row) => row.id === id));
  const prevIndex = indexOf(move.prevId);
  const nextIndex = indexOf(move.nextId);
  if (prevIndex === -1 || nextIndex === -1) return null;
  // The slot between the neighbours: the start is before index 0, the end is after the last list.
  const before = prevIndex === null ? -1 : prevIndex;
  const after = nextIndex === null ? others.length : nextIndex;
  if (after !== before + 1) return null;
  const at = (index: number | null) => (index === null ? null : Number(others[index]!.position));
  const prev = at(prevIndex);
  const next = at(nextIndex);
  // Equal or inverted positions (e.g. after a restore put two lists on one spot) are not "invalid" here:
  // `positionBetween` answers null and the caller renumbers, which repairs them.
  return { prev, next };
}

/** The position for a reorder. Renumbers the board once when the neighbours leave no room. */
async function movedPosition(
  tx: Tx,
  list: { id: string; boardId: string },
  move: { prevId: string | null; nextId: string | null },
): Promise<number | BoardRefusal> {
  let positions = await neighbourPositions(tx, list, move);
  if (!positions) return "invalid";
  let position = positionBetween(positions.prev, positions.next);
  if (position === null) {
    await renumber(tx, list.boardId);
    positions = await neighbourPositions(tx, list, move);
    if (!positions) return "invalid";
    position = positionBetween(positions.prev, positions.next);
  }
  return position ?? "invalid";
}

/** Would the change leave the board with no active Finished list? Only an active Finished list can cause it. */
async function losesLastFinished(tx: Tx, list: ListRow, change: ListChange): Promise<boolean> {
  if (!list.isFinished || list.archivedAt !== null) return false;
  const stopsBeingFinished = change.archived === true || change.isFinished === false;
  if (!stopsBeingFinished) return false;
  const others = await tx.list.count({
    where: { boardId: list.boardId, id: { not: list.id }, isFinished: true, archivedAt: null },
  });
  return others === 0;
}

function toBoard(board: {
  id: string;
  projectId: string;
  name: string;
  lists: {
    id: string;
    name: string;
    position: Prisma.Decimal;
    isFinished: boolean;
    cards: {
      id: string;
      title: string;
      priority: "LOW" | "MEDIUM" | "HIGH";
      dueDate: Date | null;
      position: Prisma.Decimal;
    }[];
  }[];
}): StoredBoard {
  return {
    id: board.id,
    projectId: board.projectId,
    name: board.name,
    lists: board.lists.map((list) => ({
      id: list.id,
      name: list.name,
      position: Number(list.position),
      isFinished: list.isFinished,
      cards: list.cards.map((card) => ({
        id: card.id,
        title: card.title,
        priority: card.priority,
        dueDate: card.dueDate ? card.dueDate.toISOString().slice(0, 10) : null,
        position: Number(card.position),
      })),
    })),
  };
}

const boardSelect = {
  id: true,
  projectId: true,
  name: true,
  lists: {
    where: { archivedAt: null },
    orderBy: [{ position: "asc" }, { id: "asc" }],
    select: {
      id: true,
      name: true,
      position: true,
      isFinished: true,
      cards: {
        where: { archivedAt: null },
        orderBy: [{ position: "asc" }, { id: "asc" }],
        select: { id: true, title: true, priority: true, dueDate: true, position: true },
      },
    },
  },
} as const satisfies Prisma.BoardSelect;

export function createPrismaBoardStore(db: PrismaClient): BoardStore {
  return {
    async findRole(projectId, userId) {
      const row = await db.membership.findUnique({
        where: { projectId_userId: { projectId, userId } },
        select: { role: true },
      });
      return row?.role ?? null;
    },
    async projectOfBoard(boardId) {
      const row = await db.board.findUnique({ where: { id: boardId }, select: { projectId: true } });
      return row?.projectId ?? null;
    },
    async projectOfList(listId) {
      const row = await db.list.findUnique({
        where: { id: listId },
        select: { board: { select: { projectId: true } } },
      });
      return row?.board.projectId ?? null;
    },
    async getBoard(boardId) {
      const row = await db.board.findUnique({ where: { id: boardId }, select: boardSelect });
      return row ? toBoard(row) : null;
    },
    async createBoard(projectId, name, guard) {
      return db.$transaction(async (tx) => {
        const project = await lockProject(tx, projectId);
        if (!project) return { result: "not_found" as const };
        const denied = await recheck(tx, projectId, guard);
        if (denied) return { result: denied };
        if (project.archived) return { result: "archived" as const };
        const last = await tx.board.aggregate({ where: { projectId }, _max: { position: true } });
        const board = await tx.board.create({
          data: { projectId, name, position: Number(last._max.position ?? 0) + 1 },
          select: { id: true },
        });
        await tx.list.createMany({
          data: DEFAULT_LISTS.map((list, index) => ({
            boardId: board.id,
            name: list.name,
            position: index + 1,
            isFinished: list.isFinished,
          })),
        });
        const created = await tx.board.findUniqueOrThrow({ where: { id: board.id }, select: boardSelect });
        return { result: "ok" as const, board: toBoard(created) };
      }, TRANSACTION);
    },
    async addList(boardId, { name, isFinished }, guard) {
      return db.$transaction(async (tx) => {
        const found = await tx.board.findUnique({ where: { id: boardId }, select: { projectId: true } });
        if (!found) return { result: "not_found" as const };
        const project = await lockProject(tx, found.projectId);
        if (!project) return { result: "not_found" as const };
        const denied = await recheck(tx, found.projectId, guard);
        if (denied) return { result: denied };
        if (project.archived) return { result: "archived" as const };
        const board = await tx.board.findUnique({ where: { id: boardId }, select: { archivedAt: true } });
        if (!board) return { result: "not_found" as const };
        if (board.archivedAt !== null) return { result: "board_archived" as const };
        const last = await tx.list.aggregate({ where: { boardId }, _max: { position: true } });
        const created = await tx.list.create({
          data: { boardId, name, isFinished, position: Number(last._max.position ?? 0) + 1 },
          select: listSelect,
        });
        return { result: "ok" as const, list: toList(created) };
      }, TRANSACTION);
    },
    async updateList(listId, change, guard) {
      return db.$transaction(async (tx) => {
        const found = await tx.list.findUnique({
          where: { id: listId },
          select: { board: { select: { projectId: true } } },
        });
        if (!found) return { result: "not_found" as const };
        const project = await lockProject(tx, found.board.projectId);
        if (!project) return { result: "not_found" as const };
        const denied = await recheck(tx, found.board.projectId, guard);
        if (denied) return { result: denied };
        if (project.archived) return { result: "archived" as const };
        // Read after the lock: every change to a list of this project goes through it.
        const list = await tx.list.findUnique({
          where: { id: listId },
          select: { ...listSelect, board: { select: { archivedAt: true } } },
        });
        if (!list) return { result: "not_found" as const };
        if (list.board.archivedAt !== null) return { result: "board_archived" as const };

        const data: Prisma.ListUpdateInput = {};
        if (list.archivedAt !== null) {
          // An archived list can only be restored, and keeps its position.
          const onlyRestore =
            change.archived === false &&
            change.name === undefined &&
            change.isFinished === undefined &&
            change.move === undefined;
          if (!onlyRestore) return { result: "list_archived" as const };
          data.archivedAt = null;
        } else {
          if (await losesLastFinished(tx, list, change)) return { result: "last_finished" as const };
          if (change.name !== undefined) data.name = change.name;
          if (change.isFinished !== undefined) data.isFinished = change.isFinished;
          if (change.archived === true) data.archivedAt = new Date();
          if (change.move) {
            const position = await movedPosition(tx, list, change.move);
            if (typeof position === "string") return { result: position };
            data.position = position;
          }
        }
        const updated = await tx.list.update({ where: { id: listId }, data, select: listSelect });
        return { result: "ok" as const, list: toList(updated) };
      }, TRANSACTION);
    },
  };
}
