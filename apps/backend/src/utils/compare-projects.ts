import { compareNames } from "./compare-names.js";

export interface ProjectSortKey {
  id: string;
  name: string;
  /** ISO 8601 string, so a plain string comparison is also a time comparison. */
  createdAt: string;
}

/** Project list order: by name, then oldest first, then id, so the order never changes between two loads. */
export function compareProjects(a: ProjectSortKey, b: ProjectSortKey): number {
  return (
    compareNames(a.name, b.name) || a.createdAt.localeCompare(b.createdAt) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  );
}
