import { normalizeProjectName } from "@board/shared";

/**
 * Whether another project already has this name, by the same rule as the server (`normalizeProjectName`).
 * Archived projects count. `exceptId` is the project being renamed, which never clashes with itself.
 * This only warns early; the server and its unique index still decide.
 */
export function hasProjectNamed(projects: { id: string; name: string }[], name: string, exceptId?: string): boolean {
  const wanted = normalizeProjectName(name);
  return wanted !== "" && projects.some((p) => p.id !== exceptId && normalizeProjectName(p.name) === wanted);
}
