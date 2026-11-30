import type { Action, MembershipRole } from "@board/shared";

/** A list row. `position` is a plain number: the database column is a decimal. */
export interface StoredList {
  id: string;
  boardId: string;
  name: string;
  position: number;
  isFinished: boolean;
  archivedAt: Date | null;
}

/** A card as the board shows it. `dueDate` is `YYYY-MM-DD`. */
export interface StoredBoardCard {
  id: string;
  title: string;
  priority: "LOW" | "MEDIUM" | "HIGH";
  dueDate: string | null;
  position: number;
}

/** A board with its lists and cards that are not archived, by position. */
export interface StoredBoard {
  id: string;
  projectId: string;
  name: string;
  lists: { id: string; name: string; position: number; isFinished: boolean; cards: StoredBoardCard[] }[];
}

/** What `PATCH /api/lists/:id` may change. `move` carries the neighbours of the drop spot. */
export interface ListChange {
  name?: string;
  isFinished?: boolean;
  archived?: boolean;
  move?: { prevId: string | null; nextId: string | null };
}

/**
 * Why a change was refused, in the order the store checks: `forbidden` (the role no longer allows it, checked
 * again under the lock), `not_found`, `archived` (the project is
 * read-only), `board_archived`, `list_archived` (an archived list can only be restored), `last_finished`
 * (the board would be left without a Finished list), `invalid` (the neighbours of a reorder are not other
 * active lists of the same board, or are in the wrong order).
 */
export type BoardRefusal =
  "forbidden" | "not_found" | "archived" | "board_archived" | "list_archived" | "last_finished" | "invalid";

/** Who writes and what they need: the store checks it again under the project lock. Left out in tests. */
export interface BoardGuard {
  userId: string;
  isSuperAdmin: boolean;
  action: Action;
}

/** The database operations the board and list routes need. Tests use an in-memory version; the server uses Prisma. */
export interface BoardStore {
  /** The person's role in the project, or null when they are not a member (or the project does not exist). */
  findRole(projectId: string, userId: string): Promise<MembershipRole | null>;
  /** The project a board belongs to, or null when there is no such board. */
  projectOfBoard(boardId: string): Promise<string | null>;
  /** The project a list belongs to, or null when there is no such list. */
  projectOfList(listId: string): Promise<string | null>;
  /** The board with its lists and cards, or null when there is no such board. */
  getBoard(boardId: string): Promise<StoredBoard | null>;
  /**
   * One transaction that locks the project: creates a board at the end (largest position + 1) with the
   * default lists. Refused when the project does not exist or is archived.
   */
  createBoard(
    projectId: string,
    name: string,
    guard?: BoardGuard,
  ): Promise<{ result: "ok"; board: StoredBoard } | { result: BoardRefusal }>;
  /**
   * Adds a list at the end: largest position of the board, archived lists included, + 1. Same lock as
   * `createBoard`. Refused when the project or the board is archived.
   */
  addList(
    boardId: string,
    input: { name: string; isFinished: boolean },
    guard?: BoardGuard,
  ): Promise<{ result: "ok"; list: StoredList } | { result: BoardRefusal }>;
  /**
   * Applies every part of `change` in one transaction (all or nothing). An archived list accepts only
   * `archived: false`, which keeps its position. A reorder renumbers the board first when the neighbours
   * are too close. Nothing is written when refused.
   */
  updateList(
    listId: string,
    change: ListChange,
    guard?: BoardGuard,
  ): Promise<{ result: "ok"; list: StoredList } | { result: BoardRefusal }>;
}
