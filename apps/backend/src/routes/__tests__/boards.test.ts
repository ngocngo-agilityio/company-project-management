import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import { boardResponseSchema, listSchema, type MembershipRole } from "@board/shared";
import { makeUser, setupApp, WEB, type FakeList } from "./test-helpers.js";

const apps: Array<{ close(): Promise<unknown> }> = [];
afterEach(async () => {
  await Promise.all(apps.splice(0).map((a) => a.close()));
});

const admin = makeUser({ name: "Admin", isSuperAdmin: true });
const owner = makeUser({ name: "Olga Owner" });
const member = makeUser({ name: "Mia Member" });
const observer = makeUser({ name: "Ben Observer" });
const outsider = makeUser({ name: "Out Sider" });

/** One project with a board of three lists (To do 1, Doing 2, Done 3 Finished); `admin` and `outsider` are not members. */
function setup(opts: { failWith?: Error; archived?: boolean; boardArchived?: boolean } = {}) {
  const ctx = setupApp([admin, owner, member, observer, outsider], opts.failWith ? { failWith: opts.failWith } : {});
  apps.push(ctx.app);
  const project = {
    id: randomUUID(),
    name: "Site",
    archivedAt: opts.archived ? new Date("2026-11-01T00:00:00Z") : null,
    createdAt: new Date(),
  };
  ctx.projects.push(project);
  const roles: [typeof owner, MembershipRole][] = [
    [owner, "OWNER"],
    [member, "MEMBER"],
    [observer, "OBSERVER"],
  ];
  ctx.memberships.push(...roles.map(([user, role]) => ({ projectId: project.id, userId: user.id, role })));
  const board = {
    id: randomUUID(),
    projectId: project.id,
    name: "Main board",
    position: 1,
    archivedAt: opts.boardArchived ? new Date("2026-11-01T00:00:00Z") : null,
  };
  ctx.boardData.boards.push(board);
  const mk = (name: string, position: number, isFinished = false) => {
    const list: FakeList = { id: randomUUID(), boardId: board.id, name, position, isFinished, archivedAt: null };
    ctx.boardData.lists.push(list);
    return list;
  };
  const todo = mk("To do", 1);
  const doing = mk("Doing", 2);
  const done = mk("Done", 3, true);
  return { ...ctx, project, board, todo, doing, done };
}

type Ctx = ReturnType<typeof setup>;
type User = ReturnType<typeof makeUser>;

async function call(ctx: Ctx, caller: User | null, method: "GET" | "POST" | "PATCH", url: string, payload?: unknown) {
  return ctx.app.inject({
    method,
    url,
    headers: { ...(caller ? { cookie: await ctx.cookieFor(caller) } : {}), origin: WEB },
    ...(payload === undefined ? {} : { payload: payload as object }),
  });
}

const boardsUrl = (ctx: Ctx) => `/api/projects/${ctx.project.id}/boards`;
const boardUrl = (ctx: Ctx) => `/api/boards/${ctx.board.id}`;
const listsUrl = (ctx: Ctx) => `/api/boards/${ctx.board.id}/lists`;
const listUrl = (list: { id: string }) => `/api/lists/${list.id}`;

describe("POST /api/projects/:id/boards", () => {
  it("lets the Owner and the Super Admin add a board with the default lists, after the existing ones", async () => {
    const ctx = setup();
    for (const caller of [owner, admin]) {
      const res = await call(ctx, caller, "POST", boardsUrl(ctx), { name: "  Sprint 2  " });
      expect(res.statusCode).toBe(201);
      const body = boardResponseSchema.parse(res.json());
      expect(body.name).toBe("Sprint 2");
      expect(body.projectId).toBe(ctx.project.id);
      expect(body.lists.map((l) => [l.name, l.position, l.isFinished])).toEqual([
        ["To do", 1, false],
        ["In progress", 2, false],
        ["Done", 3, true],
      ]);
    }
    expect(ctx.boardData.boards.map((b) => b.position)).toEqual([1, 2, 3]);
  });

  it("refuses a Member and an Observer with 403", async () => {
    const ctx = setup();
    for (const caller of [member, observer]) {
      expect((await call(ctx, caller, "POST", boardsUrl(ctx), { name: "X" })).statusCode).toBe(403);
    }
    expect(ctx.boardData.boards).toHaveLength(1);
  });

  it("answers 404 to someone outside the project and 404 to an unknown project", async () => {
    const ctx = setup();
    expect((await call(ctx, outsider, "POST", boardsUrl(ctx), { name: "X" })).statusCode).toBe(404);
    expect((await call(ctx, owner, "POST", `/api/projects/${randomUUID()}/boards`, { name: "X" })).statusCode).toBe(
      404,
    );
  });

  it("answers 401 without a session", async () => {
    const ctx = setup();
    expect((await call(ctx, null, "POST", boardsUrl(ctx), { name: "X" })).statusCode).toBe(401);
  });

  it("answers 400 for a bad name or a bad id", async () => {
    const ctx = setup();
    for (const payload of [{}, { name: "   " }, { name: "x".repeat(61) }, { name: 5 }]) {
      expect((await call(ctx, owner, "POST", boardsUrl(ctx), payload)).statusCode).toBe(400);
    }
    expect((await call(ctx, owner, "POST", "/api/projects/nope/boards", { name: "X" })).statusCode).toBe(400);
  });

  it("answers 409 in an archived project", async () => {
    const ctx = setup({ archived: true });
    const res = await call(ctx, owner, "POST", boardsUrl(ctx), { name: "X" });
    expect(res.statusCode).toBe(409);
    expect(res.json()).toEqual({ error: "conflict", message: "An archived project is read-only." });
  });
});

describe("GET /api/boards/:id", () => {
  it("lets every member and the Super Admin read the board, lists and cards by position", async () => {
    const ctx = setup();
    ctx.boardData.cards.push(
      {
        id: randomUUID(),
        listId: ctx.todo.id,
        title: "Second",
        priority: "HIGH",
        dueDate: "2026-12-01",
        position: 2,
        archivedAt: null,
      },
      {
        id: randomUUID(),
        listId: ctx.todo.id,
        title: "First",
        priority: "LOW",
        dueDate: null,
        position: 1,
        archivedAt: null,
      },
      {
        id: randomUUID(),
        listId: ctx.todo.id,
        title: "Gone",
        priority: "LOW",
        dueDate: null,
        position: 3,
        archivedAt: new Date(),
      },
    );
    ctx.boardData.lists.push({
      id: randomUUID(),
      boardId: ctx.board.id,
      name: "Old",
      position: 0.5,
      isFinished: false,
      archivedAt: new Date(),
    });
    for (const caller of [admin, owner, member, observer]) {
      const res = await call(ctx, caller, "GET", boardUrl(ctx));
      expect(res.statusCode).toBe(200);
      const body = boardResponseSchema.parse(res.json());
      expect(body.lists.map((l) => l.name)).toEqual(["To do", "Doing", "Done"]);
      expect(body.lists[0]!.cards.map((c) => c.title)).toEqual(["First", "Second"]);
    }
  });

  it("still works in an archived project", async () => {
    const ctx = setup({ archived: true });
    expect((await call(ctx, member, "GET", boardUrl(ctx))).statusCode).toBe(200);
  });

  it("answers 404 to an outsider and to an unknown board, 401 without a session, 400 for a bad id", async () => {
    const ctx = setup();
    expect((await call(ctx, outsider, "GET", boardUrl(ctx))).statusCode).toBe(404);
    expect((await call(ctx, admin, "GET", `/api/boards/${randomUUID()}`)).statusCode).toBe(404);
    expect((await call(ctx, null, "GET", boardUrl(ctx))).statusCode).toBe(401);
    expect((await call(ctx, owner, "GET", "/api/boards/nope")).statusCode).toBe(400);
  });

  it("does not leak internals when the store fails", async () => {
    const ctx = setup({ failWith: new Error("secret db detail") });
    const res = await call(ctx, owner, "GET", boardUrl(ctx));
    expect(res.statusCode).toBe(500);
    expect(res.body).not.toContain("secret db detail");
  });
});

describe("POST /api/boards/:id/lists", () => {
  it("adds the list last, after archived lists too, not Finished by default", async () => {
    const ctx = setup();
    ctx.boardData.lists.push({
      id: randomUUID(),
      boardId: ctx.board.id,
      name: "Old",
      position: 9,
      isFinished: false,
      archivedAt: new Date(),
    });
    const res = await call(ctx, owner, "POST", listsUrl(ctx), { name: " Review " });
    expect(res.statusCode).toBe(201);
    const list = listSchema.parse(res.json());
    expect(list).toMatchObject({
      name: "Review",
      position: 10,
      isFinished: false,
      archivedAt: null,
      boardId: ctx.board.id,
    });
  });

  it("can add a Finished list, also as Super Admin", async () => {
    const ctx = setup();
    const res = await call(ctx, admin, "POST", listsUrl(ctx), { name: "Shipped", isFinished: true });
    expect(res.statusCode).toBe(201);
    expect(listSchema.parse(res.json()).isFinished).toBe(true);
  });

  it("refuses a Member and an Observer with 403, an outsider with 404, no session with 401", async () => {
    const ctx = setup();
    expect((await call(ctx, member, "POST", listsUrl(ctx), { name: "X" })).statusCode).toBe(403);
    expect((await call(ctx, observer, "POST", listsUrl(ctx), { name: "X" })).statusCode).toBe(403);
    expect((await call(ctx, outsider, "POST", listsUrl(ctx), { name: "X" })).statusCode).toBe(404);
    expect((await call(ctx, null, "POST", listsUrl(ctx), { name: "X" })).statusCode).toBe(401);
    expect(ctx.boardData.lists).toHaveLength(3);
  });

  it("answers 400 for bad input", async () => {
    const ctx = setup();
    for (const payload of [{}, { name: "" }, { name: "x".repeat(61) }, { name: "A", isFinished: "yes" }]) {
      expect((await call(ctx, owner, "POST", listsUrl(ctx), payload)).statusCode).toBe(400);
    }
  });

  it("answers 409 in an archived project and in an archived board", async () => {
    const project = setup({ archived: true });
    expect((await call(project, owner, "POST", listsUrl(project), { name: "X" })).statusCode).toBe(409);
    const board = setup({ boardArchived: true });
    const res = await call(board, owner, "POST", listsUrl(board), { name: "X" });
    expect(res.statusCode).toBe(409);
    expect(res.json().message).toBe("An archived board is read-only.");
  });
});

describe("PATCH /api/lists/:id", () => {
  it("renames and flags Finished, as Owner and as Super Admin", async () => {
    const ctx = setup();
    const renamed = await call(ctx, owner, "PATCH", listUrl(ctx.todo), { name: " Backlog " });
    expect(renamed.statusCode).toBe(200);
    expect(listSchema.parse(renamed.json()).name).toBe("Backlog");
    const flagged = await call(ctx, admin, "PATCH", listUrl(ctx.doing), { isFinished: true });
    expect(listSchema.parse(flagged.json()).isFinished).toBe(true);
  });

  it("refuses a Member and an Observer with 403, an outsider with 404, no session with 401", async () => {
    const ctx = setup();
    expect((await call(ctx, member, "PATCH", listUrl(ctx.todo), { name: "X" })).statusCode).toBe(403);
    expect((await call(ctx, observer, "PATCH", listUrl(ctx.todo), { name: "X" })).statusCode).toBe(403);
    expect((await call(ctx, outsider, "PATCH", listUrl(ctx.todo), { name: "X" })).statusCode).toBe(404);
    expect((await call(ctx, null, "PATCH", listUrl(ctx.todo), { name: "X" })).statusCode).toBe(401);
    expect(ctx.todo.name).toBe("To do");
  });

  it("answers 400 for bad input", async () => {
    const ctx = setup();
    const id = ctx.todo.id;
    const bad = [
      {},
      { name: "" },
      { isFinished: "yes" },
      { prevId: id },
      { nextId: null },
      { prevId: null, nextId: null },
      { prevId: "nope", nextId: null },
      { name: "A", extra: 1 },
    ];
    for (const payload of bad) {
      expect((await call(ctx, owner, "PATCH", listUrl(ctx.todo), payload)).statusCode).toBe(400);
    }
    expect((await call(ctx, owner, "PATCH", "/api/lists/nope", { name: "A" })).statusCode).toBe(400);
  });

  it("answers 404 for an unknown list", async () => {
    const ctx = setup();
    expect((await call(ctx, admin, "PATCH", `/api/lists/${randomUUID()}`, { name: "A" })).statusCode).toBe(404);
  });

  describe("reorder", () => {
    it("puts the list in the middle of its neighbours", async () => {
      const ctx = setup();
      const res = await call(ctx, owner, "PATCH", listUrl(ctx.done), { prevId: ctx.todo.id, nextId: ctx.doing.id });
      expect(listSchema.parse(res.json()).position).toBe(1.5);
    });

    it("puts the list first and last", async () => {
      const ctx = setup();
      const first = await call(ctx, owner, "PATCH", listUrl(ctx.done), { prevId: null, nextId: ctx.todo.id });
      expect(listSchema.parse(first.json()).position).toBe(0);
      const last = await call(ctx, owner, "PATCH", listUrl(ctx.todo), { prevId: ctx.done.id, nextId: null });
      // "Done" moved to position 0, so one after it is 1.
      expect(listSchema.parse(last.json()).position).toBe(1);
    });

    it("renumbers the board when the neighbours leave no room", async () => {
      const ctx = setup();
      ctx.doing.position = 1 + 1e-9;
      const res = await call(ctx, owner, "PATCH", listUrl(ctx.done), { prevId: ctx.todo.id, nextId: ctx.doing.id });
      expect(res.statusCode).toBe(200);
      const [todo, doing, done] = [ctx.todo, ctx.doing, ctx.done].map((l) => l.position);
      expect(done).toBeGreaterThan(todo!);
      expect(done).toBeLessThan(doing!);
    });

    it("answers 400 for neighbours that are the list itself, from another board, archived, or in the wrong order", async () => {
      const ctx = setup();
      const other = setup();
      const archived = {
        id: randomUUID(),
        boardId: ctx.board.id,
        name: "Old",
        position: 5,
        isFinished: false,
        archivedAt: new Date(),
      };
      ctx.boardData.lists.push(archived);
      const bad = [
        { prevId: ctx.done.id, nextId: null },
        { prevId: ctx.doing.id, nextId: ctx.todo.id },
        { prevId: archived.id, nextId: null },
        { prevId: randomUUID(), nextId: null },
      ];
      for (const payload of bad) {
        const res = await call(ctx, owner, "PATCH", listUrl(ctx.done), payload);
        expect(res.statusCode).toBe(400);
      }
      ctx.boardData.lists.push(...other.boardData.lists);
      const cross = await call(ctx, owner, "PATCH", listUrl(ctx.done), { prevId: other.todo.id, nextId: null });
      expect(cross.statusCode).toBe(400);
      expect(ctx.done.position).toBe(3);
    });
  });

  describe("Finished rule", () => {
    it("refuses to archive or unflag the last Finished list with 409", async () => {
      const ctx = setup();
      for (const payload of [{ archived: true }, { isFinished: false }]) {
        const res = await call(ctx, owner, "PATCH", listUrl(ctx.done), payload);
        expect(res.statusCode).toBe(409);
        expect(res.json()).toEqual({ error: "conflict", message: "A board needs at least one Finished list." });
      }
      expect(ctx.done).toMatchObject({ isFinished: true, archivedAt: null });
    });

    it("allows it when another active Finished list exists", async () => {
      const ctx = setup();
      ctx.doing.isFinished = true;
      expect((await call(ctx, owner, "PATCH", listUrl(ctx.done), { archived: true })).statusCode).toBe(200);
      expect(ctx.done.archivedAt).not.toBeNull();
    });

    it("does not count an archived Finished list", async () => {
      const ctx = setup();
      ctx.boardData.lists.push({
        id: randomUUID(),
        boardId: ctx.board.id,
        name: "Old",
        position: 9,
        isFinished: true,
        archivedAt: new Date(),
      });
      expect((await call(ctx, owner, "PATCH", listUrl(ctx.done), { archived: true })).statusCode).toBe(409);
    });

    it("refuses a combined archive and unflag of the last Finished list", async () => {
      const ctx = setup();
      const res = await call(ctx, owner, "PATCH", listUrl(ctx.done), { isFinished: false, archived: true });
      expect(res.statusCode).toBe(409);
    });
  });

  describe("archive and restore", () => {
    it("archives a list and keeps its cards, and restores it at the same position", async () => {
      const ctx = setup();
      const card = {
        id: randomUUID(),
        listId: ctx.todo.id,
        title: "Keep",
        priority: "LOW" as const,
        dueDate: null,
        position: 1,
        archivedAt: null,
      };
      ctx.boardData.cards.push(card);
      const archived = await call(ctx, owner, "PATCH", listUrl(ctx.todo), { archived: true });
      expect(listSchema.parse(archived.json()).archivedAt).not.toBeNull();
      expect(card.archivedAt).toBeNull();
      const board = boardResponseSchema.parse((await call(ctx, owner, "GET", boardUrl(ctx))).json());
      expect(board.lists.map((l) => l.name)).toEqual(["Doing", "Done"]);
      const restored = await call(ctx, owner, "PATCH", listUrl(ctx.todo), { archived: false });
      expect(listSchema.parse(restored.json())).toMatchObject({ archivedAt: null, position: 1 });
    });

    it("refuses any other change to an archived list with 409", async () => {
      const ctx = setup();
      ctx.todo.archivedAt = new Date();
      for (const payload of [
        { name: "X" },
        { isFinished: true },
        { archived: true },
        { archived: false, name: "X" },
        { prevId: ctx.doing.id, nextId: null },
      ]) {
        const res = await call(ctx, owner, "PATCH", listUrl(ctx.todo), payload);
        expect(res.statusCode).toBe(409);
      }
      expect(ctx.todo.name).toBe("To do");
    });
  });

  it("applies a combined change all or nothing", async () => {
    const ctx = setup();
    const refused = await call(ctx, owner, "PATCH", listUrl(ctx.todo), {
      name: "New",
      prevId: ctx.todo.id,
      nextId: null,
    });
    expect(refused.statusCode).toBe(400);
    expect(ctx.todo.name).toBe("To do");
    const ok = await call(ctx, owner, "PATCH", listUrl(ctx.todo), {
      name: "New",
      isFinished: true,
      prevId: ctx.done.id,
      nextId: null,
    });
    expect(listSchema.parse(ok.json())).toMatchObject({ name: "New", isFinished: true, position: 4 });
  });

  it("answers 409 in an archived project and in an archived board", async () => {
    const project = setup({ archived: true });
    expect((await call(project, owner, "PATCH", listUrl(project.todo), { name: "X" })).statusCode).toBe(409);
    const board = setup({ boardArchived: true });
    expect((await call(board, owner, "PATCH", listUrl(board.todo), { name: "X" })).statusCode).toBe(409);
  });
});
