/**
 * The form of a project name used to tell whether two names are the same: lowercase, surrounding spaces
 * removed and each run of spaces collapsed to one. Accents are kept, so "Plánning" and "Planning" differ.
 * The database index uses the same rule (see the migration `unique_project_name`).
 */
export function normalizeProjectName(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}
