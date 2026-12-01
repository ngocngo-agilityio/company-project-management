import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError, apiErrorMessage, fetchProjects, isNameTakenError, fetchMe, logout } from "../client";

const me = {
  id: "6f1c2f9e-5b0e-4f3a-9a53-3f0c2d9d1a11",
  email: "a@example.com",
  name: "A",
  avatarUrl: null,
  isSuperAdmin: false,
};

afterEach(() => vi.unstubAllGlobals());

describe("fetchMe", () => {
  it("sends the cookie and returns the person", async () => {
    const fetchMock = vi.fn(() => Promise.resolve(Response.json(me)));
    vi.stubGlobal("fetch", fetchMock);
    await expect(fetchMe()).resolves.toEqual(me);
    expect(fetchMock).toHaveBeenCalledWith("/api/me", { credentials: "include" });
  });

  it("returns null when not signed in (401)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.resolve(Response.json({ error: "unauthorized" }, { status: 401 }))),
    );
    await expect(fetchMe()).resolves.toBeNull();
  });

  it("throws on any other error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.resolve(new Response("x", { status: 500 }))),
    );
    await expect(fetchMe()).rejects.toThrow(/500/);
  });
});

describe("logout", () => {
  it("posts with the cookie", async () => {
    const fetchMock = vi.fn(() => Promise.resolve(new Response(null, { status: 204 })));
    vi.stubGlobal("fetch", fetchMock);
    await expect(logout()).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledWith("/auth/logout", { method: "POST", credentials: "include" });
  });

  it("throws when the server refuses", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.resolve(new Response("x", { status: 500 }))),
    );
    await expect(logout()).rejects.toThrow(/500/);
  });
});

describe("ApiRequestError", () => {
  const answer = (body: BodyInit, status: number) =>
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.resolve(new Response(body, { status }))),
    );

  it("carries the error code of the body", async () => {
    answer(JSON.stringify({ error: "name_taken" }), 409);
    const error = await fetchProjects().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiRequestError);
    expect((error as ApiRequestError).status).toBe(409);
    expect(isNameTakenError(error)).toBe(true);
  });

  it("tells name_taken from the archived conflict, both 409", async () => {
    answer(JSON.stringify({ error: "conflict" }), 409);
    expect(isNameTakenError(await fetchProjects().catch((e: unknown) => e))).toBe(false);
  });

  it("keeps the status when the body is not JSON or has an unknown code", async () => {
    answer("<html>", 502);
    const html = (await fetchProjects().catch((e: unknown) => e)) as ApiRequestError;
    expect([html.status, html.code]).toEqual([502, undefined]);

    answer(JSON.stringify({ error: "something_new" }), 409);
    const unknown = (await fetchProjects().catch((e: unknown) => e)) as ApiRequestError;
    expect([unknown.status, unknown.code]).toEqual([409, undefined]);
  });

  it("keeps the server's message so the screen can show it", async () => {
    const message = "A project needs at least one Owner. Make someone else an Owner first.";
    answer(JSON.stringify({ error: "conflict", message }), 409);
    const error = await fetchProjects().catch((e: unknown) => e);
    expect((error as ApiRequestError).serverMessage).toBe(message);
    expect(apiErrorMessage(error, "fallback")).toBe(message);
  });

  it("falls back when the server sent no message", () => {
    expect(apiErrorMessage(new ApiRequestError(500), "fallback")).toBe("fallback");
    expect(apiErrorMessage(new Error("network"), "fallback")).toBe("fallback");
  });

  it("is not name_taken for other errors", () => {
    expect(isNameTakenError(new Error("x"))).toBe(false);
    expect(isNameTakenError(new ApiRequestError(409))).toBe(false);
  });
});
