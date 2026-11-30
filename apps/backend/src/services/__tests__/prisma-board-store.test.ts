import { describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "../../generated/prisma/client.js";
import { createPrismaBoardStore } from "../prisma-board-store.js";

interface Row {
  id: string;
  boardId: string;
  name: string;
  position: number;
  isFinished: boolean;
  archivedAt: Date | null;
}

/**
 * A stand-in for Prisma with one project, one board and the lists given. `$transaction` runs callbacks one
 * after the other, like the `FOR UPDATE` lock on the project row does. `locks` counts the lock statements.
 */
function fakeDb(opts: { archived?: boolean; projectExists?: boolean; lists?: Row[] } = {}) {
  const lists: Row[] = opts.lists ?? [];
  const locks = { count: 0 };
  let queue: Promise<unknown> = Promise.resolve();
  const decimal = (n: number) => n as unknown as never;
  const asRow = (r: Row) => ({ ...r, position: decimal(r.position) });
  const tx = {
    $queryRaw: async () => {
      locks.count += 1;
      return opts.projectExists === false ? [] : [{ archived_at: opts.archived ? new Date() : null }];
    },
    board: {
      findUnique: async () => ({ projectId: "p", archivedAt: null }),
    },
    list: {
      findUnique: async ({ where }: { where: { id: string } }) => {
        const row = lists.find((l) => l.id === where.id);
        return row ? { ...asRow(row), board: { projectId: "p", archivedAt: null } } : null;
      },
      aggregate: async () => ({ _max: { position: lists.length ? Math.max(...lists.map((l) => l.position)) : null } }),
      count: async ({ where }: { where: { id: { not: string } } }) =>
        lists.filter((l) => l.id !== where.id.not && l.isFinished && l.archivedAt === null).length,
      create: async ({ data }: { data: Omit<Row, "id" | "archivedAt"> }) => {
        const row = { ...data, id: `l${lists.length + 1}`, archivedAt: null };
        lists.push(row);
        return asRow(row);
      },
      update: async ({ where, data }: { where: { id: string }; data: Partial<Row> }) => {
        const row = lists.find((l) => l.id === where.id)!;
        Object.assign(row, data);
        return asRow(row);
      },
    },
  };
  const $transaction = vi.fn((fn: (t: unknown) => Promise<unknown>) => {
    const run = queue.then(() => fn(tx));
    queue = run.catch(() => undefined);
    return run;
  });
  return { db: { $transaction } as unknown as PrismaClient, $transaction, lists, locks };
}

const row = (id: string, position: number, over: Partial<Row> = {}): Row => ({
  id,
  boardId: "b",
  name: id,
  position,
  isFinished: false,
  archivedAt: null,
  ...over,
});

describe("createPrismaBoardStore.addList", () => {
  it("locks the project and puts the list after the largest position", async () => {
    const { db, lists, locks, $transaction } = fakeDb({
      lists: [row("a", 1), row("b", 7, { archivedAt: new Date() })],
    });
    const out = await createPrismaBoardStore(db).addList("b", { name: "New", isFinished: false });
    expect(out).toMatchObject({ result: "ok", list: { name: "New", position: 8 } });
    expect($transaction).toHaveBeenCalledTimes(1);
    expect(locks.count).toBe(1);
    expect(lists).toHaveLength(3);
  });

  it("gives two lists added at the same moment different positions", async () => {
    const { db, lists } = fakeDb({ lists: [row("a", 1)] });
    const store = createPrismaBoardStore(db);
    await Promise.all([
      store.addList("b", { name: "X", isFinished: false }),
      store.addList("b", { name: "Y", isFinished: false }),
    ]);
    expect(lists.map((l) => l.position).sort()).toEqual([1, 2, 3]);
  });

  it("answers archived and writes nothing on an archived project", async () => {
    const { db, lists } = fakeDb({ archived: true, lists: [row("a", 1)] });
    expect(await createPrismaBoardStore(db).addList("b", { name: "X", isFinished: false })).toEqual({
      result: "archived",
    });
    expect(lists).toHaveLength(1);
  });
});

describe("createPrismaBoardStore.updateList", () => {
  it("lets only one of two Finished lists be archived at the same moment", async () => {
    const { db, lists } = fakeDb({ lists: [row("a", 1, { isFinished: true }), row("b", 2, { isFinished: true })] });
    const store = createPrismaBoardStore(db);
    const results = await Promise.all([
      store.updateList("a", { archived: true }),
      store.updateList("b", { archived: true }),
    ]);
    expect(results.map((r) => r.result).sort()).toEqual(["last_finished", "ok"]);
    expect(lists.filter((l) => l.isFinished && l.archivedAt === null)).toHaveLength(1);
  });

  it("answers archived and changes nothing on an archived project", async () => {
    const { db, lists } = fakeDb({ archived: true, lists: [row("a", 1)] });
    expect(await createPrismaBoardStore(db).updateList("a", { name: "X" })).toEqual({ result: "archived" });
    expect(lists[0]!.name).toBe("a");
  });

  it("answers not_found for an unknown list", async () => {
    const { db } = fakeDb({ lists: [] });
    expect(await createPrismaBoardStore(db).updateList("zzz", { name: "X" })).toEqual({ result: "not_found" });
  });
});
