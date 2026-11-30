import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import { projectMemberListResponseSchema, projectMemberSchema, type MembershipRole } from "@board/shared";
import { makeUser, setupApp, WEB } from "./test-helpers.js";

const apps: Array<{ close(): Promise<unknown> }> = [];
afterEach(async () => {
  await Promise.all(apps.splice(0).map((a) => a.close()));
});

const admin = makeUser({ name: "Admin", isSuperAdmin: true });
const owner = makeUser({ name: "Olga Owner" });
const owner2 = makeUser({ name: "Otto Owner" });
const member = makeUser({ name: "Mia Member" });
const observer = makeUser({ name: "Ben Observer" });
const outsider = makeUser({ name: "Out Sider" });

/** One project with the people above in it; `outsider` and `admin` are not members. */
function setup(opts: { failWith?: Error; archived?: boolean; owners?: 1 | 2 } = {}) {
  const ctx = setupApp(
    [admin, owner, owner2, member, observer, outsider],
    opts.failWith ? { failWith: opts.failWith } : {},
  );
  apps.push(ctx.app);
  const project = {
    id: randomUUID(),
    name: "Site",
    archivedAt: opts.archived ? new Date("2026-11-01T00:00:00Z") : null,
    createdAt: new Date(),
  };
  ctx.projects.push(project);
  const rows: { userId: string; role: MembershipRole }[] = [
    { userId: owner.id, role: "OWNER" },
    { userId: member.id, role: "MEMBER" },
    { userId: observer.id, role: "OBSERVER" },
  ];
  if (opts.owners === 2) rows.push({ userId: owner2.id, role: "OWNER" });
  ctx.memberships.push(...rows.map((r) => ({ projectId: project.id, ...r })));
  const roleOf = (userId: string) => ctx.memberships.find((m) => m.userId === userId)?.role;
  return { ...ctx, project, roleOf };
}

type Ctx = ReturnType<typeof setup>;
type User = ReturnType<typeof makeUser>;

async function call(
  ctx: Ctx,
  caller: User | null,
  method: "GET" | "PATCH" | "DELETE",
  target: string,
  payload?: unknown,
) {
  const url = `/api/projects/${ctx.project.id}/members${method === "GET" ? "" : `/${target}`}`;
  return ctx.app.inject({
    method,
    url,
    headers: { ...(caller ? { cookie: await ctx.cookieFor(caller) } : {}), origin: WEB },
    ...(payload === undefined ? {} : { payload: payload as object }),
  });
}

describe("GET /api/projects/:id/members", () => {
  it("lets every member and the Super Admin list the members, Owners first then by name", async () => {
    const ctx = setup({ owners: 2 });
    for (const caller of [admin, owner, member, observer]) {
      const res = await call(ctx, caller, "GET", "");
      expect(res.statusCode).toBe(200);
      const body = projectMemberListResponseSchema.parse(res.json());
      expect(body.members.map((m) => [m.name, m.role])).toEqual([
        ["Olga Owner", "OWNER"],
        ["Otto Owner", "OWNER"],
        ["Mia Member", "MEMBER"],
        ["Ben Observer", "OBSERVER"],
      ]);
    }
  });

  it("never returns the Google account id", async () => {
    const ctx = setup();
    const res = await call(ctx, owner, "GET", "");
    expect(JSON.stringify(res.json())).not.toContain("googleId");
  });

  it("answers 404 to a person outside the project", async () => {
    const res = await call(setup(), outsider, "GET", "");
    expect(res.statusCode).toBe(404);
  });

  it("answers 404 to the Super Admin for a project that does not exist", async () => {
    const ctx = setup();
    const res = await ctx.app.inject({
      method: "GET",
      url: `/api/projects/${randomUUID()}/members`,
      headers: { cookie: await ctx.cookieFor(admin) },
    });
    expect(res.statusCode).toBe(404);
  });

  it("answers 401 without a session and 400 for a bad id", async () => {
    const ctx = setup();
    expect((await call(ctx, null, "GET", "")).statusCode).toBe(401);
    const bad = await ctx.app.inject({
      method: "GET",
      url: "/api/projects/not-a-uuid/members",
      headers: { cookie: await ctx.cookieFor(owner) },
    });
    expect(bad.statusCode).toBe(400);
  });

  it("still works on an archived project", async () => {
    const res = await call(setup({ archived: true }), member, "GET", "");
    expect(res.statusCode).toBe(200);
  });

  it("answers 500 without details when the store fails", async () => {
    const res = await call(setup({ failWith: new Error("db password leaked") }), owner, "GET", "");
    expect(res.statusCode).toBe(500);
    expect(res.json()).toEqual({ error: "internal_error" });
  });
});

describe("PATCH /api/projects/:id/members/:userId", () => {
  it("lets an Owner and the Super Admin change a role and answers the member", async () => {
    for (const caller of [owner, admin]) {
      const ctx = setup();
      const res = await call(ctx, caller, "PATCH", member.id, { role: "OBSERVER" });
      expect(res.statusCode).toBe(200);
      const body = projectMemberSchema.parse(res.json());
      expect(body).toMatchObject({ userId: member.id, role: "OBSERVER", name: "Mia Member" });
      expect(ctx.roleOf(member.id)).toBe("OBSERVER");
    }
  });

  it("answers 200 and changes nothing when the role is already that one", async () => {
    const ctx = setup();
    const res = await call(ctx, owner, "PATCH", member.id, { role: "MEMBER" });
    expect(res.statusCode).toBe(200);
    expect(ctx.roleOf(member.id)).toBe("MEMBER");
  });

  it("answers 403 to a Member and an Observer, and changes nothing", async () => {
    for (const caller of [member, observer]) {
      const ctx = setup();
      const res = await call(ctx, caller, "PATCH", observer.id, { role: "OWNER" });
      expect(res.statusCode).toBe(403);
      expect(ctx.roleOf(observer.id)).toBe("OBSERVER");
    }
  });

  it("answers 404 to a person outside the project", async () => {
    const ctx = setup();
    const res = await call(ctx, outsider, "PATCH", member.id, { role: "OBSERVER" });
    expect(res.statusCode).toBe(404);
    expect(ctx.roleOf(member.id)).toBe("MEMBER");
  });

  it("answers 404 when the target is not in the project", async () => {
    const res = await call(setup(), owner, "PATCH", outsider.id, { role: "MEMBER" });
    expect(res.statusCode).toBe(404);
  });

  it("answers 401 without a session", async () => {
    expect((await call(setup(), null, "PATCH", member.id, { role: "OWNER" })).statusCode).toBe(401);
  });

  it("answers 400 for a bad role, SUPER_ADMIN, a missing body and a bad user id", async () => {
    const ctx = setup();
    for (const payload of [{ role: "BOSS" }, { role: "SUPER_ADMIN" }, {}, undefined]) {
      expect((await call(ctx, owner, "PATCH", member.id, payload)).statusCode).toBe(400);
    }
    expect((await call(ctx, owner, "PATCH", "nope", { role: "OWNER" })).statusCode).toBe(400);
  });

  it("refuses to demote the only Owner, even for the Super Admin, with a clear 409", async () => {
    for (const caller of [owner, admin]) {
      const ctx = setup();
      const res = await call(ctx, caller, "PATCH", owner.id, { role: "MEMBER" });
      expect(res.statusCode).toBe(409);
      expect(res.json()).toEqual({
        error: "conflict",
        message: "A project needs at least one Owner. Make someone else an Owner first.",
      });
      expect(ctx.roleOf(owner.id)).toBe("OWNER");
    }
  });

  it("lets an Owner demote themselves when another Owner remains", async () => {
    const ctx = setup({ owners: 2 });
    const res = await call(ctx, owner, "PATCH", owner.id, { role: "MEMBER" });
    expect(res.statusCode).toBe(200);
    expect(ctx.roleOf(owner.id)).toBe("MEMBER");
  });

  it("lets the only Owner stay Owner (same role) and promote a Member", async () => {
    const ctx = setup();
    expect((await call(ctx, owner, "PATCH", owner.id, { role: "OWNER" })).statusCode).toBe(200);
    expect((await call(ctx, owner, "PATCH", member.id, { role: "OWNER" })).statusCode).toBe(200);
    expect((await call(ctx, owner, "PATCH", owner.id, { role: "MEMBER" })).statusCode).toBe(200);
  });

  it("answers 409 on an archived project", async () => {
    const ctx = setup({ archived: true });
    const res = await call(ctx, owner, "PATCH", member.id, { role: "OBSERVER" });
    expect(res.statusCode).toBe(409);
    expect(res.json()).toEqual({ error: "conflict", message: "An archived project is read-only." });
    expect(ctx.roleOf(member.id)).toBe("MEMBER");
  });

  it("refuses a request from another origin", async () => {
    const ctx = setup();
    const res = await ctx.app.inject({
      method: "PATCH",
      url: `/api/projects/${ctx.project.id}/members/${member.id}`,
      headers: { cookie: await ctx.cookieFor(owner), origin: "https://evil.example.com" },
      payload: { role: "OBSERVER" },
    });
    expect(res.statusCode).toBe(403);
    expect(ctx.roleOf(member.id)).toBe("MEMBER");
  });

  it("answers 500 without details when the store fails", async () => {
    const res = await call(setup({ failWith: new Error("boom") }), owner, "PATCH", member.id, { role: "OBSERVER" });
    expect(res.statusCode).toBe(500);
    expect(res.json()).toEqual({ error: "internal_error" });
  });
});

describe("DELETE /api/projects/:id/members/:userId", () => {
  it("lets an Owner and the Super Admin remove someone: 204, only the membership goes", async () => {
    for (const caller of [owner, admin]) {
      const ctx = setup();
      const res = await call(ctx, caller, "DELETE", member.id);
      expect(res.statusCode).toBe(204);
      expect(res.body).toBe("");
      expect(ctx.roleOf(member.id)).toBeUndefined();
      // The person is not deactivated and keeps their row, so their name stays in history.
      expect(member.deactivatedAt).toBeNull();
    }
  });

  it("lets a Member and an Observer leave", async () => {
    for (const caller of [member, observer]) {
      const ctx = setup();
      const res = await call(ctx, caller, "DELETE", caller.id);
      expect(res.statusCode).toBe(204);
      expect(ctx.roleOf(caller.id)).toBeUndefined();
    }
  });

  it("lets a person who left still sign in and see no project", async () => {
    const ctx = setup();
    const cookie = await ctx.cookieFor(member);
    await ctx.app.inject({
      method: "DELETE",
      url: `/api/projects/${ctx.project.id}/members/${member.id}`,
      headers: { cookie, origin: WEB },
    });
    const again = await ctx.app.inject({ method: "GET", url: "/api/projects", headers: { cookie } });
    expect(again.statusCode).toBe(200);
    expect(again.json()).toEqual({ projects: [] });
  });

  it("answers 403 when a Member or Observer removes someone else", async () => {
    for (const caller of [member, observer]) {
      const ctx = setup();
      const res = await call(ctx, caller, "DELETE", owner.id);
      expect(res.statusCode).toBe(403);
      expect(ctx.roleOf(owner.id)).toBe("OWNER");
    }
  });

  it("answers 404 to a person outside the project, and for a target who is not in it", async () => {
    const ctx = setup();
    expect((await call(ctx, outsider, "DELETE", member.id)).statusCode).toBe(404);
    expect((await call(ctx, outsider, "DELETE", outsider.id)).statusCode).toBe(404);
    expect((await call(ctx, owner, "DELETE", outsider.id)).statusCode).toBe(404);
    expect(ctx.roleOf(member.id)).toBe("MEMBER");
  });

  it("answers 401 without a session and 400 for a bad user id", async () => {
    const ctx = setup();
    expect((await call(ctx, null, "DELETE", member.id)).statusCode).toBe(401);
    expect((await call(ctx, owner, "DELETE", "nope")).statusCode).toBe(400);
  });

  it("refuses to remove the only Owner or let them leave, even for the Super Admin", async () => {
    for (const caller of [owner, admin]) {
      const ctx = setup();
      const res = await call(ctx, caller, "DELETE", owner.id);
      expect(res.statusCode).toBe(409);
      expect(res.json()).toEqual({
        error: "conflict",
        message: "A project needs at least one Owner. Make someone else an Owner first.",
      });
      expect(ctx.roleOf(owner.id)).toBe("OWNER");
    }
  });

  it("lets an Owner leave while another Owner remains, but not the second one afterwards", async () => {
    const ctx = setup({ owners: 2 });
    expect((await call(ctx, owner, "DELETE", owner.id)).statusCode).toBe(204);
    expect((await call(ctx, owner2, "DELETE", owner2.id)).statusCode).toBe(409);
    expect(ctx.roleOf(owner2.id)).toBe("OWNER");
  });

  it("answers 409 on an archived project, leaving included", async () => {
    const ctx = setup({ archived: true });
    for (const [caller, target] of [
      [owner, member.id],
      [member, member.id],
    ] as const) {
      const res = await call(ctx, caller, "DELETE", target);
      expect(res.statusCode).toBe(409);
      expect(res.json()).toEqual({ error: "conflict", message: "An archived project is read-only." });
    }
    expect(ctx.roleOf(member.id)).toBe("MEMBER");
  });

  it("refuses a request from another origin", async () => {
    const ctx = setup();
    const res = await ctx.app.inject({
      method: "DELETE",
      url: `/api/projects/${ctx.project.id}/members/${member.id}`,
      headers: { cookie: await ctx.cookieFor(owner), origin: "https://evil.example.com" },
    });
    expect(res.statusCode).toBe(403);
    expect(ctx.roleOf(member.id)).toBe("MEMBER");
  });

  it("answers 500 without details when the store fails", async () => {
    const res = await call(setup({ failWith: new Error("boom") }), owner, "DELETE", member.id);
    expect(res.statusCode).toBe(500);
    expect(res.json()).toEqual({ error: "internal_error" });
  });
});
