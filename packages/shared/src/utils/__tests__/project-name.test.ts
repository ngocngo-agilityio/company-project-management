import { describe, expect, it } from "vitest";
import { normalizeProjectName } from "../project-name.js";

describe("normalizeProjectName", () => {
  it("ignores case, surrounding spaces and repeated spaces", () => {
    const same = ["Q1 Planning", "q1 planning", "  Q1 Planning ", "Q1   Planning", "Q1\tPlanning"];
    expect(new Set(same.map(normalizeProjectName)).size).toBe(1);
  });

  it("keeps accents, so names that differ by an accent are different", () => {
    expect(normalizeProjectName("Q1 Plánning")).not.toBe(normalizeProjectName("Q1 Planning"));
  });

  it("is idempotent", () => {
    const once = normalizeProjectName("  A  B ");
    expect(normalizeProjectName(once)).toBe(once);
  });
});
