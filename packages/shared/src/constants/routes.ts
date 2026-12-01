/** Screens of the web app. */
export const WEB_ROUTES = {
  HOME: "/",
  LOGIN: "/login",
  PROJECTS: "/projects",
  PROJECT: "/projects/:projectId",
  PROJECT_MEMBERS: "/projects/:projectId/members",
  MY_CARDS: "/my-cards",
  PEOPLE: "/people",
} as const;

/** Paths the API answers. The web proxy (`vite.config.ts`) forwards `/health`, `/api` and `/auth`. */
export const API_ROUTES = {
  HEALTH: "/health",
  ME: "/api/me",
  PROJECTS: "/api/projects",
  /** `PATCH` renames a project. Super Admin only. */
  PROJECT: "/api/projects/:id",
  PROJECT_ARCHIVE: "/api/projects/:id/archive",
  PROJECT_RESTORE: "/api/projects/:id/restore",
  /** `GET` lists the members of a project (any member or the Super Admin). */
  PROJECT_MEMBERS: "/api/projects/:id/members",
  /** `PATCH` changes a role, `DELETE` removes a member or lets the person leave. */
  PROJECT_MEMBER: "/api/projects/:id/members/:userId",
  /** `POST` adds a board (with the default lists). Owner or Super Admin. */
  PROJECT_BOARDS: "/api/projects/:id/boards",
  /** `GET` the board with its lists and cards (any member or the Super Admin). */
  BOARD: "/api/boards/:id",
  /** `POST` adds a list at the end. Owner or Super Admin. */
  BOARD_LISTS: "/api/boards/:id/lists",
  /** `PATCH` renames, reorders, flags Finished, archives or restores a list. Owner or Super Admin. */
  LIST: "/api/lists/:id",
  PEOPLE: "/api/people",
  /** `GET` lists, `POST` creates an invitation that has no project. Super Admin only. */
  INVITATIONS: "/api/invitations",
  INVITATION_RESEND: "/api/invitations/:id/resend",
  /** Exists only when the backend runs with `E2E=1`. Never on Render. */
  TEST_LOGIN: "/api/test/login",
  GOOGLE_SIGN_IN: "/auth/google",
  GOOGLE_CALLBACK: "/auth/google/callback",
  LOGOUT: "/auth/logout",
  ABOUT: "/about",
  PRIVACY: "/privacy",
} as const;

/** Every `/auth/...` path starts with this. */
export const AUTH_ROUTE_PREFIX = "/auth/";
