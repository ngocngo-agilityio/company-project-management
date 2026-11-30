import type { ProjectListResponse } from "@board/shared";

type Project = ProjectListResponse["projects"][number];

/** How a name is compared for "same name": trimmed, ignoring upper and lower case. */
export function normalizeProjectName(name: string): string {
  return name.trim().toLocaleLowerCase();
}

/** The ids of the projects that share their name with at least one other project in `projects`. */
export function sameNameIds(projects: readonly Pick<Project, "id" | "name">[]): Set<string> {
  const byName = new Map<string, string[]>();
  for (const { id, name } of projects) {
    const key = normalizeProjectName(name);
    byName.set(key, [...(byName.get(key) ?? []), id]);
  }
  return new Set([...byName.values()].filter((ids) => ids.length > 1).flat());
}

/** Is there another project (not `exceptId`) with this name? Used for the warning when naming a project. */
export function hasProjectNamed(
  projects: readonly Pick<Project, "id" | "name">[],
  name: string,
  exceptId?: string,
): boolean {
  const wanted = normalizeProjectName(name);
  return (
    wanted !== "" &&
    projects.some((project) => project.id !== exceptId && normalizeProjectName(project.name) === wanted)
  );
}

const monthYear = new Intl.DateTimeFormat("en", { month: "short", year: "numeric", timeZone: "UTC" });

/**
 * "Quang Tran · Nov 2026": who owns it and when it was created, to tell apart projects with the same name.
 * The member preview lists Owners first. A project with no member shows the date only.
 */
export function projectMeta(project: Pick<Project, "createdAt" | "members">): string {
  const date = monthYear.format(new Date(project.createdAt));
  const owner = project.members[0]?.name;
  return owner ? `${owner} · ${date}` : date;
}
