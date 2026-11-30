import { randomUUID } from "node:crypto";
import {
  DEFAULT_LISTS,
  normalizeProjectName,
  positionBetween,
  PROJECT_MEMBER_PREVIEW_MAX,
  SESSION_COOKIE_NAME,
} from "@board/shared";
import { buildApp } from "../../app.js";
import type { GoogleAuth } from "../../services/google.js";
import type {
  AuthStore,
  BoardStore,
  CreatedProject,
  InvitationStore,
  MemberStore,
  PeopleStore,
  ProjectStore,
  StoredInvitation,
  StoredBoard,
  StoredBoardCard,
  StoredList,
  StoredProject,
  StoredProjectSummary,
  StoredProjectWithRole,
  StoredUser,
} from "../../types/index.js";

export const WEB = "https://web.example.com";
export const NOW = new Date("2026-11-27T08:00:00.000Z");

export function makeUser(over: Partial<StoredUser> = {}): StoredUser {
  return {
    id: randomUUID(),
    email: `${randomUUID()}@example.com`,
    name: "Person",
    avatarUrl: null,
    googleId: null,
    isSuperAdmin: false,
    deactivatedAt: null,
    ...over,
  };
}

/** AuthStore that only knows sessions; sign-in itself is not used by these tests. */
function makeAuthStore(users: StoredUser[]) {
  const sessions = new Map<string, { id: string; userId: string }>();
  const unused = async (): Promise<never> => {
    throw new Error("not used in this test");
  };
  const store: AuthStore = {
    findUser: unused,
    updateProfile: unused,
    hasPendingInvitation: unused,
    admit: unused,
    async createSession(userId) {
      const id = randomUUID();
      sessions.set(id, { id, userId });
      return { id };
    },
    async findSession(id) {
      const row = sessions.get(id);
      if (!row) return null;
      return {
        id,
        expiresAt: new Date(NOW.getTime() + 60_000),
        lastUsedAt: NOW,
        user: users.find((u) => u.id === row.userId)!,
      };
    },
    async touchSession() {},
    async deleteSession(id) {
      sessions.delete(id);
    },
  };
  return { store, sessions };
}

/**
 * In-memory ProjectStore. `failWith` makes createProject throw, like a database error mid-transaction.
 * Like the unique index in the database, it refuses a name another project has, archived or not.
 */
export function makeProjectStore(users: StoredUser[], opts: { failWith?: Error } = {}) {
  const projects: StoredProject[] = [];
  const memberships: { projectId: string; userId: string; role: "OWNER" | "MEMBER" | "OBSERVER" }[] = [];
  const created: CreatedProject[] = [];
  const roleOrder = { OWNER: 0, MEMBER: 1, OBSERVER: 2 } as const;
  /** Counts and the avatar preview, worked out from the memberships like the database would. */
  const withStats = (project: StoredProject): StoredProjectSummary => {
    const members = memberships
      .filter((m) => m.projectId === project.id)
      .map((m) => ({ role: m.role, user: users.find((u) => u.id === m.userId)! }))
      .sort((a, b) => roleOrder[a.role] - roleOrder[b.role] || a.user.name.localeCompare(b.user.name));
    return {
      ...project,
      boardCount: created.filter((c) => c.project.id === project.id).length || 1,
      memberCount: members.length,
      members: members.slice(0, PROJECT_MEMBER_PREVIEW_MAX).map(({ user }) => ({
        id: user.id,
        name: user.name,
        avatarUrl: user.avatarUrl,
      })),
    };
  };
  const nameTaken = (name: string, exceptId?: string) =>
    projects.some((p) => p.id !== exceptId && normalizeProjectName(p.name) === normalizeProjectName(name));
  const store: ProjectStore = {
    async createProject({ name, ownerId }) {
      if (opts.failWith) throw opts.failWith;
      const owner = users.find((u) => u.id === ownerId && !u.deactivatedAt);
      if (!owner) return null;
      if (nameTaken(name)) return "name_taken";
      const project = { id: randomUUID(), name, archivedAt: null, createdAt: NOW };
      projects.push(project);
      memberships.push({ projectId: project.id, userId: owner.id, role: "OWNER" });
      const result: CreatedProject = {
        project,
        ownerId: owner.id,
        board: {
          id: randomUUID(),
          name: "Main board",
          lists: [
            { id: randomUUID(), name: "To do", position: 1, isFinished: false },
            { id: randomUUID(), name: "In progress", position: 2, isFinished: false },
            { id: randomUUID(), name: "Done", position: 3, isFinished: true },
          ],
        },
      };
      created.push(result);
      return result;
    },
    async setArchived(id, archived) {
      const project = projects.find((p) => p.id === id);
      if (!project) return "not_found";
      if ((project.archivedAt !== null) === archived) return "unchanged";
      project.archivedAt = archived ? NOW : null;
      return "ok";
    },
    async rename(id, name) {
      if (opts.failWith) throw opts.failWith;
      const project = projects.find((p) => p.id === id);
      if (!project) return "not_found";
      if (project.archivedAt !== null) return "archived";
      if (nameTaken(name, id)) return "name_taken";
      project.name = name;
      return "ok";
    },
    async listAll() {
      return projects.map(withStats);
    },
    async listForUser(userId): Promise<StoredProjectWithRole[]> {
      return memberships
        .filter((m) => m.userId === userId)
        .map((m) => ({ ...withStats(projects.find((p) => p.id === m.projectId)!), role: m.role }));
    },
  };
  return { store, projects, memberships, created };
}

/**
 * In-memory MemberStore over the same project and membership arrays as the project store, with the same
 * rules as the database one: not found, then archived, then last Owner. `failWith` makes it throw.
 */
export function makeMemberStore(
  users: StoredUser[],
  projects: StoredProject[],
  memberships: { projectId: string; userId: string; role: "OWNER" | "MEMBER" | "OBSERVER" }[],
  opts: { failWith?: Error } = {},
): MemberStore {
  const toMember = (m: (typeof memberships)[number]) => {
    const user = users.find((u) => u.id === m.userId)!;
    return { userId: user.id, name: user.name, email: user.email, avatarUrl: user.avatarUrl, role: m.role };
  };
  /** Shared checks of `changeRole` and `removeMember`. */
  const guard = (projectId: string, userId: string, takesOwnerAway: (role: string) => boolean) => {
    if (opts.failWith) throw opts.failWith;
    const project = projects.find((p) => p.id === projectId);
    const target = memberships.find((m) => m.projectId === projectId && m.userId === userId);
    if (!project || !target) return "not_found" as const;
    if (project.archivedAt !== null) return "archived" as const;
    const owners = memberships.filter((m) => m.projectId === projectId && m.role === "OWNER").length;
    if (takesOwnerAway(target.role) && owners <= 1) return "last_owner" as const;
    return target;
  };
  return {
    async listMembers(projectId) {
      if (opts.failWith) throw opts.failWith;
      if (!projects.some((p) => p.id === projectId)) return null;
      return memberships.filter((m) => m.projectId === projectId).map(toMember);
    },
    async findRole(projectId, userId) {
      return memberships.find((m) => m.projectId === projectId && m.userId === userId)?.role ?? null;
    },
    async changeRole(projectId, userId, role) {
      const target = guard(projectId, userId, (current) => current === "OWNER" && role !== "OWNER");
      if (typeof target === "string") return { result: target };
      target.role = role;
      return { result: "ok", member: toMember(target) };
    },
    async removeMember(projectId, userId) {
      const target = guard(projectId, userId, (current) => current === "OWNER");
      if (typeof target === "string") return target;
      memberships.splice(memberships.indexOf(target), 1);
      return "ok";
    },
  };
}

export interface FakeBoard {
  id: string;
  projectId: string;
  name: string;
  position: number;
  archivedAt: Date | null;
}
export type FakeList = StoredList;
export type FakeCard = StoredBoardCard & { listId: string; archivedAt: Date | null };

/**
 * In-memory BoardStore over the same project and membership arrays, with the same rules as the database
 * one: not found, archived project, archived board, archived list, last Finished list, reorder neighbours.
 * `failWith` makes it throw.
 */
export function makeBoardStore(
  projects: StoredProject[],
  memberships: { projectId: string; userId: string; role: "OWNER" | "MEMBER" | "OBSERVER" }[],
  opts: { failWith?: Error } = {},
) {
  const boards: FakeBoard[] = [];
  const lists: FakeList[] = [];
  const cards: FakeCard[] = [];
  const check = () => {
    if (opts.failWith) throw opts.failWith;
  };
  const byPosition = <T extends { position: number }>(rows: T[]) => [...rows].sort((a, b) => a.position - b.position);
  const toBoard = (board: FakeBoard): StoredBoard => ({
    id: board.id,
    projectId: board.projectId,
    name: board.name,
    lists: byPosition(lists.filter((l) => l.boardId === board.id && l.archivedAt === null)).map((l) => ({
      id: l.id,
      name: l.name,
      position: l.position,
      isFinished: l.isFinished,
      cards: byPosition(cards.filter((c) => c.listId === l.id && c.archivedAt === null)).map(
        ({ id, title, priority, dueDate, position }) => ({ id, title, priority, dueDate, position }),
      ),
    })),
  });
  const maxPosition = (rows: { position: number }[]) => rows.reduce((max, r) => Math.max(max, r.position), 0);
  const renumber = (boardId: string) =>
    byPosition(lists.filter((l) => l.boardId === boardId)).forEach((l, i) => (l.position = i + 1));
  /** The positions of the neighbours of a drop spot, or null when they are not valid. */
  const neighbours = (list: FakeList, move: { prevId: string | null; nextId: string | null }) => {
    const ids = [move.prevId, move.nextId].filter((id): id is string => id !== null);
    if (new Set(ids).size !== ids.length || ids.includes(list.id)) return null;
    const rows = lists.filter((l) => ids.includes(l.id) && l.boardId === list.boardId && l.archivedAt === null);
    if (rows.length !== ids.length) return null;
    const at = (id: string | null) => (id === null ? null : rows.find((r) => r.id === id)!.position);
    const prev = at(move.prevId);
    const next = at(move.nextId);
    return { prev, next };
  };
  const store: BoardStore = {
    async findRole(projectId, userId) {
      return memberships.find((m) => m.projectId === projectId && m.userId === userId)?.role ?? null;
    },
    async projectOfBoard(boardId) {
      return boards.find((b) => b.id === boardId)?.projectId ?? null;
    },
    async projectOfList(listId) {
      const list = lists.find((l) => l.id === listId);
      return boards.find((b) => b.id === list?.boardId)?.projectId ?? null;
    },
    async getBoard(boardId) {
      check();
      const board = boards.find((b) => b.id === boardId);
      return board ? toBoard(board) : null;
    },
    async createBoard(projectId, name) {
      check();
      const project = projects.find((p) => p.id === projectId);
      if (!project) return { result: "not_found" };
      if (project.archivedAt !== null) return { result: "archived" };
      const board: FakeBoard = {
        id: randomUUID(),
        projectId,
        name,
        position: maxPosition(boards.filter((b) => b.projectId === projectId)) + 1,
        archivedAt: null,
      };
      boards.push(board);
      DEFAULT_LISTS.forEach((l, i) =>
        lists.push({
          id: randomUUID(),
          boardId: board.id,
          name: l.name,
          position: i + 1,
          isFinished: l.isFinished,
          archivedAt: null,
        }),
      );
      return { result: "ok", board: toBoard(board) };
    },
    async addList(boardId, { name, isFinished }) {
      check();
      const board = boards.find((b) => b.id === boardId);
      if (!board) return { result: "not_found" };
      if (projects.find((p) => p.id === board.projectId)!.archivedAt !== null) return { result: "archived" };
      if (board.archivedAt !== null) return { result: "board_archived" };
      const list: FakeList = {
        id: randomUUID(),
        boardId,
        name,
        isFinished,
        position: maxPosition(lists.filter((l) => l.boardId === boardId)) + 1,
        archivedAt: null,
      };
      lists.push(list);
      return { result: "ok", list: { ...list } };
    },
    async updateList(listId, change) {
      check();
      const list = lists.find((l) => l.id === listId);
      const board = boards.find((b) => b.id === list?.boardId);
      if (!list || !board) return { result: "not_found" };
      if (projects.find((p) => p.id === board.projectId)!.archivedAt !== null) return { result: "archived" };
      if (board.archivedAt !== null) return { result: "board_archived" };
      // Work on a copy, so a refusal halfway leaves nothing written, like a rolled-back transaction.
      const next = { ...list };
      if (list.archivedAt !== null) {
        const onlyRestore =
          change.archived === false && change.name === undefined && change.isFinished === undefined && !change.move;
        if (!onlyRestore) return { result: "list_archived" };
        next.archivedAt = null;
      } else {
        const stops = change.archived === true || change.isFinished === false;
        const others = lists.filter(
          (l) => l.boardId === list.boardId && l.id !== list.id && l.isFinished && l.archivedAt === null,
        );
        if (list.isFinished && stops && others.length === 0) return { result: "last_finished" };
        if (change.name !== undefined) next.name = change.name;
        if (change.isFinished !== undefined) next.isFinished = change.isFinished;
        if (change.archived === true) next.archivedAt = NOW;
        if (change.move) {
          let around = neighbours(list, change.move);
          if (!around) return { result: "invalid" };
          let position = positionBetween(around.prev, around.next);
          if (position === null) {
            renumber(list.boardId);
            around = neighbours(list, change.move);
            if (!around) return { result: "invalid" };
            position = positionBetween(around.prev, around.next);
          }
          if (position === null) return { result: "invalid" };
          next.position = position;
        }
      }
      Object.assign(list, next);
      return { result: "ok", list: { ...list } };
    },
  };
  return { store, boards, lists, cards };
}

/** Returns the full user rows, Google id included, so a route that spreads a row would leak it in tests. */
export function makePeopleStore(users: StoredUser[]): PeopleStore {
  return {
    async listPeople({ activeOnly }) {
      return users.filter((u) => !activeOnly || !u.deactivatedAt);
    },
  };
}

/**
 * In-memory InvitationStore with the same rules as the database one: an active person is refused, a
 * Pending account invitation (even past its date) blocks a new one, a deactivated person is reactivated.
 */
export function makeInvitationStore(users: StoredUser[]) {
  const rows: StoredInvitation[] = [];
  const store: InvitationStore = {
    async list() {
      return [...rows].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    },
    async createAccountInvitation({ email, invitedById, now, expiresAt }) {
      const person = users.find((u) => u.email === email);
      if (person && !person.deactivatedAt) return { result: "active_user" };
      const inviter = users.find((u) => u.id === invitedById)!;
      const base = {
        id: randomUUID(),
        email,
        project: null,
        role: null,
        invitedBy: { id: inviter.id, name: inviter.name },
      };
      if (person) {
        person.deactivatedAt = null;
        rows
          .filter((r) => r.email === email && !r.project && r.status === "PENDING")
          .forEach((r) => (r.status = "ACCEPTED"));
        const invitation: StoredInvitation = { ...base, status: "ACCEPTED", createdAt: now, expiresAt };
        rows.push(invitation);
        return { result: "reactivated", invitation };
      }
      if (rows.some((r) => r.email === email && !r.project && r.status === "PENDING")) {
        return { result: "pending_exists" };
      }
      const invitation: StoredInvitation = { ...base, status: "PENDING", createdAt: now, expiresAt };
      rows.push(invitation);
      return { result: "created", invitation };
    },
    async resend({ id, expiresAt }) {
      const row = rows.find((r) => r.id === id);
      if (!row) return { result: "not_found" };
      if (row.status !== "PENDING" && row.status !== "EXPIRED") return { result: "not_resendable" };
      row.status = "PENDING";
      row.expiresAt = expiresAt;
      return { result: "ok", invitation: row };
    },
  };
  return { store, rows };
}

const noGoogle: GoogleAuth = {
  async register() {},
  async fetchProfile() {
    throw new Error("not used in this test");
  },
};

/** An app with project and people routes, and a `cookieFor(user)` that signs a person in. */
export function setupApp(users: StoredUser[], opts: { failWith?: Error } = {}) {
  const { store, sessions } = makeAuthStore(users);
  const projectData = makeProjectStore(users, opts);
  const invitationData = makeInvitationStore(users);
  const boardData = makeBoardStore(projectData.projects, projectData.memberships, opts);
  const app = buildApp({
    webOrigin: WEB,
    auth: {
      store,
      projects: projectData.store,
      people: makePeopleStore(users),
      invitations: invitationData.store,
      boards: boardData.store,
      members: makeMemberStore(users, projectData.projects, projectData.memberships, opts),
      google: noGoogle,
      crossSite: true,
      now: () => NOW,
    },
  });
  async function cookieFor(user: StoredUser) {
    const { id } = await store.createSession(user.id, NOW);
    return `${SESSION_COOKIE_NAME}=${id}`;
  }
  return { app, sessions, cookieFor, invitationRows: invitationData.rows, ...projectData, boardData };
}
