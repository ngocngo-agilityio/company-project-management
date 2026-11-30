import { describe, expect, it } from "vitest";
import { hasProjectNamed, normalizeProjectName, projectMeta, sameNameIds } from "../project-label";
import { projectColorIndex } from "../project-badge";

const p = (id: string, name: string) => ({ id, name });

describe("normalizeProjectName", () => {
  it("trims and ignores case", () => {
    expect(normalizeProjectName("  Launch ")).toBe("launch");
  });
});

describe("sameNameIds", () => {
  it("returns the ids that share a name, ignoring case and spaces", () => {
    const ids = sameNameIds([p("1", "Launch"), p("2", " launch "), p("3", "Site"), p("4", "Launch")]);
    expect([...ids].sort()).toEqual(["1", "2", "4"]);
  });

  it("is empty when every name is different", () => {
    expect(sameNameIds([p("1", "A"), p("2", "B")]).size).toBe(0);
  });
});

describe("hasProjectNamed", () => {
  const list = [p("1", "Launch"), p("2", "Site")];
  it("finds another project with the name, ignoring case and spaces", () => {
    expect(hasProjectNamed(list, "  LAUNCH ")).toBe(true);
  });
  it("does not count the project being renamed", () => {
    expect(hasProjectNamed(list, "Launch", "1")).toBe(false);
  });
  it("ignores an empty name and a free name", () => {
    expect(hasProjectNamed(list, "   ")).toBe(false);
    expect(hasProjectNamed(list, "Brand new")).toBe(false);
  });
});

describe("projectMeta", () => {
  it("says the owner and the month and year of creation", () => {
    const members = [{ id: "u", name: "Quang Tran", avatarUrl: null }];
    expect(projectMeta({ createdAt: "2026-11-20T10:00:00.000Z", members })).toBe("Quang Tran · Nov 2026");
  });
  it("shows only the date when nobody is a member", () => {
    expect(projectMeta({ createdAt: "2026-01-31T23:59:00.000Z", members: [] })).toBe("Jan 2026");
  });
});

describe("projectColorIndex", () => {
  it("depends on the id and stays within 0..5", () => {
    const a = projectColorIndex("8b1c2f9e-5b0e-4f3a-9a53-3f0c2d9d1a33");
    expect(a).toBe(projectColorIndex("8b1c2f9e-5b0e-4f3a-9a53-3f0c2d9d1a33"));
    expect(a).toBeGreaterThanOrEqual(0);
    expect(a).toBeLessThanOrEqual(5);
  });
});
