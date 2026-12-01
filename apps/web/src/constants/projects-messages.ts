import type { Role } from "@board/shared";

/** Projects screen: what each role is called. */
export const ROLE_LABELS: Record<Role, string> = {
  SUPER_ADMIN: "Super Admin",
  OWNER: "Project Owner",
  MEMBER: "Member",
  OBSERVER: "Observer",
};

/** Projects screen: empty, error and list texts. */
export const PROJECTS_MESSAGES = {
  TITLE: "Projects",
  EMPTY_MEMBER: "You have not been added to a project yet",
  EMPTY_MEMBER_HINT: "Ask a Project Owner or the Super Admin to invite you.",
  EMPTY_ADMIN: "No projects yet",
  EMPTY_ADMIN_HINT: "Create the first project and choose who owns it.",
  LOAD_FAILED_TITLE: "We could not load your projects.",
  LOAD_FAILED_TEXT: "Check your connection and try again.",
  ARCHIVED: "Archived · read-only",
  ARCHIVED_SECTION: "Archived projects",
  ARCHIVED_COL_PROJECT: "Project",
  ARCHIVED_COL_STATE: "State",
  ARCHIVED_COL_ACTIONS: "Actions",
  ARCHIVED_EMPTY: "No archived projects.",
  OPEN_BOARD: "Open board",
  RESTORE: "Restore",
  RETRY: "Try again",
  CREATE_BUTTON: "Create project",
  LIST_LABEL: "Your projects",
  STAT_OPEN_CARDS: "open cards",
  STAT_OVERDUE: "overdue",
  statBoards: (count: number) => (count === 1 ? "board" : "boards"),
  MEMBERS_LABEL: "Members",
  moreMembers: (count: number) => `${count} more ${count === 1 ? "member" : "members"}`,
} as const;

/** CreateProjectDialog: labels, hints and errors. */
export const CREATE_PROJECT_MESSAGES = {
  TITLE: "New project",
  NAME_LABEL: "Project name",
  NAME_PLACEHOLDER: "e.g. Q1 planning",
  OWNER_LABEL: "Owner",
  HINT: "A board with To do, In progress and Done is created automatically.",
  SUBMIT: "Create project",
  CANCEL: "Cancel",
  NAME_REQUIRED: "Enter a project name.",
  NAME_TOO_LONG: (max: number) => `Use ${max} characters or fewer.`,
  NAME_TAKEN: "Another project already uses this name.",
  OWNER_REQUIRED: "Choose an owner.",
  PEOPLE_FAILED_TITLE: "We could not load the people list.",
  FAILED_INVALID: "The server did not accept this name or owner. Check them and try again.",
  FAILED_FORBIDDEN: "Only the Super Admin can create projects.",
  FAILED_OTHER: "We could not create the project. Check your connection and try again.",
} as const;

/** ArchiveProjectDialog: the confirm before a project becomes read-only. */
export const ARCHIVE_PROJECT_MESSAGES = {
  TRIGGER: "Archive project",
  title: (name: string) => `Archive "${name}"?`,
  TEXT: "The project becomes read-only for everyone and leaves the project list. Its board, lists and cards go with it. Only the Super Admin can see it.",
  CANCEL: "Cancel",
  SUBMIT: "Archive project",
  FAILED_CONFLICT: "This project is already archived. Close this window and the list will refresh.",
  FAILED_FORBIDDEN: "Only the Super Admin can archive projects.",
  FAILED_OTHER: "We could not archive the project. Check your connection and try again.",
} as const;

/** ProjectBoard: the temporary page behind "Open board" until the board screen exists. */
export const PROJECT_PAGE_MESSAGES = {
  COMING_SOON: "The board comes in a later sprint.",
  ARCHIVED_NOTE: "This project is archived and read-only.",
  MEMBERS: "Members",
  BACK: "Back to projects",
} as const;

/** RenameProjectDialog: the form behind the pencil in the project header. */
export const RENAME_PROJECT_MESSAGES = {
  TRIGGER: "Rename project",
  TITLE: "Rename project",
  HINT: "The new name shows in the sidebar and the Projects list.",
  NAME_LABEL: "Project name",
  SUBMIT: "Save",
  CANCEL: "Cancel",
  NAME_REQUIRED: "Enter a project name.",
  NAME_TOO_LONG: (max: number) => `Use ${max} characters or fewer.`,
  NAME_TAKEN: "Another project already uses this name.",
  FAILED_INVALID: "The server did not accept this name. Check it and try again.",
  FAILED_FORBIDDEN: "Only the Super Admin can rename projects.",
  FAILED_NOT_FOUND: "This project no longer exists. Close this window and the list will refresh.",
  FAILED_ARCHIVED: "This project is archived and read-only. Restore it to rename it.",
  FAILED_OTHER: "We could not rename the project. Check your connection and try again.",
} as const;

/** Sidebar: the project list. */
export const SIDEBAR_PROJECTS_MESSAGES = {
  LABEL: "Your projects",
  FILTER: "Filter projects",
  NO_MATCH: "No project matches",
  STALE: "Could not refresh the list. Showing the last one.",
  LOADING: "Loading projects",
  EMPTY: "No projects yet",
  FAILED: "We could not load your projects.",
  RETRY: "Try again",
  BOARD: "Board",
  MEMBERS: "Members",
} as const;

/**
 * Toasts after a project action. A failure inside a dialog stays in that dialog, next to the form and what
 * was typed. Only an action with no dialog open (Restore, Undo) reports its failure in an error toast.
 */
export const PROJECT_TOAST_MESSAGES = {
  created: (name: string) => `Created "${name}".`,
  renamed: (name: string) => `Renamed to "${name}".`,
  /** `name` is read from the loaded list, so it can be missing; the sentence still makes sense. */
  archived: (name?: string) => (name ? `Archived "${name}".` : "Project archived."),
  restored: (name?: string) => (name ? `Restored "${name}".` : "Project restored."),
  UNDO: "Undo",
  UNDO_FAILED: "Could not undo. Restore it from the archived list.",
  RETRY: "Try again",
  /** `name` is read from the loaded list, so it can be missing. */
  restoreFailed: (name?: string) =>
    name
      ? `Could not restore "${name}". Check your connection.`
      : "Could not restore the project. Check your connection.",
} as const;
