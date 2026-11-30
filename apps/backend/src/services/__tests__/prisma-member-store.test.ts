import { describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "../../generated/prisma/client.js";
import { createPrismaMemberStore } from "../prisma-member-store.js";

type Role = "OWNER" | "MEMBER" | "OBSERVER";

/**
 * A stand-in for Prisma with one project. `$transaction` runs callbacks one after the other, like the
 * `FOR UPDATE` lock on the project row does, and a tick sits between the Owner count and the write so a
 * missing lock would let two requests both see "two Owners". `locks` counts the lock statements.
 */
function fakeDb(opts: { archived?: boolean; projectExists?: boolean; roles?: Record<string, Role> } = {}) {
  const roles = new Map<string, Role>(Object.entries(opts.roles ?? { a: "OWNER", b: "OWNER", c: "MEMBER" }));
  const users = new Map(
    [...roles.keys()].map((id) => [id, { id, name: id, email: `${id}@example.com`, avatarUrl: null }]),
  );
  const locks = { count: 0 };
  let queue: Promise<unknown> = Promise.resolve();
  const tick = () => new Promise((resolve) => setTimeout(resolve, 1));
  const key = (where: { projectId_userId: { userId: string } }) => where.projectId_userId.userId;

  const tx = {
    $queryRaw: async () => {
      locks.count += 1;
      return opts.projectExists === false ? [] : [{ archived_at: opts.archived ? new Date() : null }];
    },
    membership: {
      findUnique: async ({ where }: { where: { projectId_userId: { userId: string } } }) => {
        const role = roles.get(key(where));
        return role ? { role } : null;
      },
      count: async () => {
        const n = [...roles.values()].filter((r) => r === "OWNER").length;
        await tick();
        return n;
      },
      update: async ({ where, data }: { where: { projectId_userId: { userId: string } }; data: { role: Role } }) => {
        roles.set(key(where), data.role);
        return { role: data.role, user: users.get(key(where)) };
      },
      delete: async ({ where }: { where: { projectId_userId: { userId: string } } }) => {
        roles.delete(key(where));
        return {};
      },
    },
  };
  const $transaction = vi.fn((fn: (t: unknown) => Promise<unknown>) => {
    const run = queue.then(() => fn(tx));
    queue = run.catch(() => undefined);
    return run;
  });
  return { db: { $transaction } as unknown as PrismaClient, $transaction, roles, locks };
}

describe("createPrismaMemberStore.removeMember", () => {
  it("locks the project and deletes only the membership, in one transaction", async () => {
    const { db, $transaction, roles, locks } = fakeDb();
    expect(await createPrismaMemberStore(db).removeMember("p", "c")).toBe("ok");
    expect($transaction).toHaveBeenCalledTimes(1);
    expect(locks.count).toBe(1);
    expect(roles.has("c")).toBe(false);
  });

  it("refuses the last Owner and writes nothing", async () => {
    const { db, roles } = fakeDb({ roles: { a: "OWNER", c: "MEMBER" } });
    expect(await createPrismaMemberStore(db).removeMember("p", "a")).toBe("last_owner");
    expect(roles.get("a")).toBe("OWNER");
  });

  it("lets only one of two Owners leave at the same moment", async () => {
    const { db, roles } = fakeDb();
    const store = createPrismaMemberStore(db);
    const results = await Promise.all([store.removeMember("p", "a"), store.removeMember("p", "b")]);
    expect([...results].sort()).toEqual(["last_owner", "ok"]);
    expect([...roles.values()].filter((r) => r === "OWNER")).toHaveLength(1);
  });

  it("answers not_found for no project or a person who is not in it, before archived", async () => {
    expect(await createPrismaMemberStore(fakeDb({ projectExists: false }).db).removeMember("p", "a")).toBe("not_found");
    expect(await createPrismaMemberStore(fakeDb({ archived: true }).db).removeMember("p", "zzz")).toBe("not_found");
  });

  it("answers archived and changes nothing on an archived project", async () => {
    const { db, roles } = fakeDb({ archived: true });
    expect(await createPrismaMemberStore(db).removeMember("p", "c")).toBe("archived");
    expect(roles.has("c")).toBe(true);
  });
});

describe("createPrismaMemberStore.changeRole", () => {
  it("changes the role and answers the member", async () => {
    const { db, roles } = fakeDb();
    const out = await createPrismaMemberStore(db).changeRole("p", "c", "OBSERVER");
    expect(out).toMatchObject({ result: "ok", member: { userId: "c", role: "OBSERVER", email: "c@example.com" } });
    expect(roles.get("c")).toBe("OBSERVER");
  });

  it("refuses to demote the last Owner but lets an Owner keep the role", async () => {
    const { db, roles } = fakeDb({ roles: { a: "OWNER", c: "MEMBER" } });
    const store = createPrismaMemberStore(db);
    expect(await store.changeRole("p", "a", "MEMBER")).toEqual({ result: "last_owner" });
    expect((await store.changeRole("p", "a", "OWNER")).result).toBe("ok");
    expect(roles.get("a")).toBe("OWNER");
  });

  it("lets only one of two Owners demote themselves at the same moment", async () => {
    const { db, roles } = fakeDb();
    const store = createPrismaMemberStore(db);
    const results = await Promise.all([store.changeRole("p", "a", "MEMBER"), store.changeRole("p", "b", "MEMBER")]);
    expect(results.map((r) => r.result).sort()).toEqual(["last_owner", "ok"]);
    expect([...roles.values()].filter((r) => r === "OWNER")).toHaveLength(1);
  });

  it("answers archived on an archived project", async () => {
    const { db } = fakeDb({ archived: true });
    expect(await createPrismaMemberStore(db).changeRole("p", "c", "OBSERVER")).toEqual({ result: "archived" });
  });
});
