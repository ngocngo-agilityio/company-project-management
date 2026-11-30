import { describe, expect, it } from "vitest";
import { compareProjects } from "../compare-projects.js";

const p = (id: string, name: string, createdAt: string) => ({ id, name, createdAt });

describe("compareProjects", () => {
  it("orders by name first, ignoring case", () => {
    const list = [p("1", "beta", "2026-01-01T00:00:00.000Z"), p("2", "Alpha", "2026-02-01T00:00:00.000Z")];
    expect(list.sort(compareProjects).map((x) => x.id)).toEqual(["2", "1"]);
  });

  it("puts the oldest first when the names are the same", () => {
    const list = [p("a", "Twin", "2026-02-01T00:00:00.000Z"), p("b", "Twin", "2026-01-01T00:00:00.000Z")];
    expect(list.sort(compareProjects).map((x) => x.id)).toEqual(["b", "a"]);
  });

  it("falls back to id when the name and creation date are the same", () => {
    const at = "2026-01-01T00:00:00.000Z";
    const list = [p("b", "Twin", at), p("c", "twin", at), p("a", "Twin", at)];
    expect(list.sort(compareProjects).map((x) => x.id)).toEqual(["a", "b", "c"]);
    expect(compareProjects(p("a", "Twin", at), p("a", "Twin", at))).toBe(0);
  });
});
