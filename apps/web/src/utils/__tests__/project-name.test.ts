import { describe, expect, it } from "vitest";
import { hasProjectNamed } from "../project-name";

const projects = [
  { id: "a", name: "Website" },
  { id: "b", name: "Q1  Planning" },
];

describe("hasProjectNamed", () => {
  it.each(["Website", "website", "  WEBSITE ", "q1 planning"])("finds %j", (name) => {
    expect(hasProjectNamed(projects, name)).toBe(true);
  });

  it("does not match a name that differs by an accent or a letter", () => {
    expect(hasProjectNamed(projects, "Wébsite")).toBe(false);
    expect(hasProjectNamed(projects, "Websites")).toBe(false);
  });

  it("never clashes with the project being renamed", () => {
    expect(hasProjectNamed(projects, "WEBSITE", "a")).toBe(false);
    expect(hasProjectNamed(projects, "website", "b")).toBe(true);
  });

  it("treats an empty name as free", () => {
    expect(hasProjectNamed(projects, "   ")).toBe(false);
  });
});
