import {
  API_ERROR,
  API_ROUTES,
  HTTP_STATUS,
  apiErrorSchema,
  createProjectResponseSchema,
  invitationListResponseSchema,
  invitationResponseSchema,
  projectArchiveResponseSchema,
  updateProjectResponseSchema,
  healthResponseSchema,
  meResponseSchema,
  peopleListResponseSchema,
  projectListResponseSchema,
  projectMemberListResponseSchema,
  projectMemberSchema,
  type ApiError,
  type CreateInvitationRequest,
  type CreateProjectRequest,
  type CreateProjectResponse,
  type InvitationListResponse,
  type InvitationResponse,
  type ProjectArchiveResponse,
  type UpdateProjectRequest,
  type UpdateProjectResponse,
  type HealthResponse,
  type MeResponse,
  type PeopleListResponse,
  type ProjectListResponse,
  type ProjectMember,
  type ProjectMemberListResponse,
  type UpdateMemberRequest,
} from "@board/shared";
import { API_URL } from "../constants";
import { WAKE_UP_TIMEOUT_MS } from "../constants";

export async function fetchHealth(): Promise<HealthResponse> {
  const res = await fetch(`${API_URL}${API_ROUTES.HEALTH}`, { signal: AbortSignal.timeout(WAKE_UP_TIMEOUT_MS) });
  if (!res.ok) throw new Error(`API answered ${res.status}`);
  return healthResponseSchema.parse(await res.json());
}

/** Thrown by an API call the server refused with 401. The query client reacts by sending the person to sign-in. */
export class UnauthorizedError extends Error {
  constructor() {
    super("Not signed in");
    this.name = "UnauthorizedError";
  }
}

/** Ends the session on the server (row deleted, cookie cleared). Answers 204 even when there was no session. */
export async function logout(): Promise<void> {
  const res = await fetch(`${API_URL}${API_ROUTES.LOGOUT}`, { method: "POST", credentials: "include" });
  if (!res.ok) throw new Error(`API answered ${res.status}`);
}

/** The signed-in person, or null when there is no valid session (401). The cookie crosses addresses. */
export async function fetchMe(): Promise<MeResponse | null> {
  const res = await fetch(`${API_URL}${API_ROUTES.ME}`, { credentials: "include" });
  if (res.status === HTTP_STATUS.UNAUTHORIZED) return null;
  if (!res.ok) throw new Error(`API answered ${res.status}`);
  return meResponseSchema.parse(await res.json());
}

/** An API call the server answered with an error status (other than 401, which is `UnauthorizedError`). */
export class ApiRequestError extends Error {
  readonly status: number;
  /** The `error` code in the body (for example `name_taken`), when the server sent one we know. */
  readonly code: ApiError["error"] | undefined;
  /** The `message` in the body, meant for people (for example the last-Owner rule), when the server sent one. */
  readonly serverMessage: string | undefined;
  constructor(status: number, code?: ApiError["error"], serverMessage?: string) {
    super(`API answered ${status}`);
    this.name = "ApiRequestError";
    this.status = status;
    this.code = code;
    this.serverMessage = serverMessage;
  }
}

/** The server's own sentence for a refusal, or `fallback` when it sent none (network error, 500, unknown body). */
export function apiErrorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiRequestError && error.serverMessage ? error.serverMessage : fallback;
}

/** True when the server refused a create or a rename because another project has the name. */
export function isNameTakenError(error: unknown): boolean {
  return error instanceof ApiRequestError && error.code === API_ERROR.NAME_TAKEN;
}

async function readError(res: Response): Promise<ApiRequestError> {
  try {
    const parsed = apiErrorSchema.safeParse(await res.json());
    return parsed.success
      ? new ApiRequestError(res.status, parsed.data.error, parsed.data.message)
      : new ApiRequestError(res.status);
  } catch {
    return new ApiRequestError(res.status); // not JSON: the status alone says what happened
  }
}

async function readJson<T>(res: Response, schema: { parse: (data: unknown) => T }): Promise<T> {
  if (res.status === HTTP_STATUS.UNAUTHORIZED) throw new UnauthorizedError();
  if (!res.ok) throw await readError(res);
  return schema.parse(await res.json());
}

/** For answers with no body (204). */
async function readEmpty(res: Response): Promise<void> {
  if (res.status === HTTP_STATUS.UNAUTHORIZED) throw new UnauthorizedError();
  if (!res.ok) throw await readError(res);
}

/** The projects the signed-in person belongs to (all of them for the Super Admin). */
export async function fetchProjects(): Promise<ProjectListResponse> {
  const res = await fetch(`${API_URL}${API_ROUTES.PROJECTS}`, { credentials: "include" });
  return readJson(res, projectListResponseSchema);
}

/** People who can be picked as Owner: the Super Admin only; deactivated people are left out. */
export async function fetchActivePeople(): Promise<PeopleListResponse> {
  const res = await fetch(`${API_URL}${API_ROUTES.PEOPLE}?status=active`, { credentials: "include" });
  return readJson(res, peopleListResponseSchema);
}

/** Everyone, deactivated people included, for the People screen. Super Admin only. */
export async function fetchAllPeople(): Promise<PeopleListResponse> {
  const res = await fetch(`${API_URL}${API_ROUTES.PEOPLE}?status=all`, { credentials: "include" });
  return readJson(res, peopleListResponseSchema);
}

function memberUrl(projectId: string, userId: string): string {
  return `${API_URL}${API_ROUTES.PROJECT_MEMBER.replace(":id", encodeURIComponent(projectId)).replace(":userId", encodeURIComponent(userId))}`;
}

/** The members of a project. Any member or the Super Admin; 404 for anyone else. */
export async function fetchProjectMembers(projectId: string): Promise<ProjectMemberListResponse> {
  const res = await fetch(`${API_URL}${API_ROUTES.PROJECT_MEMBERS.replace(":id", encodeURIComponent(projectId))}`, {
    credentials: "include",
  });
  return readJson(res, projectMemberListResponseSchema);
}

/** Changes a member's role. Owner or Super Admin; 409 for the last Owner or an archived project. */
export async function updateMemberRole(
  projectId: string,
  userId: string,
  body: UpdateMemberRequest,
): Promise<ProjectMember> {
  const res = await fetch(memberUrl(projectId, userId), {
    method: "PATCH",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return readJson(res, projectMemberSchema);
}

/** Removes a member, or lets the signed-in person leave when `userId` is theirs. 409 for the last Owner. */
export async function removeMember(projectId: string, userId: string): Promise<void> {
  const res = await fetch(memberUrl(projectId, userId), { method: "DELETE", credentials: "include" });
  return readEmpty(res);
}

/** Creates a project with its first board. Super Admin only (the server answers 403 to anyone else). */
export async function createProject(body: CreateProjectRequest): Promise<CreateProjectResponse> {
  const res = await fetch(`${API_URL}${API_ROUTES.PROJECTS}`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return readJson(res, createProjectResponseSchema);
}

/** Renames a project. Super Admin only (403 for anyone else); 409 when the project is archived or the name is taken (`name_taken`). */
export async function renameProject(projectId: string, body: UpdateProjectRequest): Promise<UpdateProjectResponse> {
  const res = await fetch(`${API_URL}${API_ROUTES.PROJECT.replace(":id", encodeURIComponent(projectId))}`, {
    method: "PATCH",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return readJson(res, updateProjectResponseSchema);
}

async function postProjectAction(route: string, projectId: string): Promise<ProjectArchiveResponse> {
  const res = await fetch(`${API_URL}${route.replace(":id", encodeURIComponent(projectId))}`, {
    method: "POST",
    credentials: "include",
  });
  return readJson(res, projectArchiveResponseSchema);
}

/** Marks a project archived (read-only for everyone). Super Admin only. */
export function archiveProject(projectId: string): Promise<ProjectArchiveResponse> {
  return postProjectAction(API_ROUTES.PROJECT_ARCHIVE, projectId);
}

/** Brings an archived project back. Super Admin only. */
export function restoreProject(projectId: string): Promise<ProjectArchiveResponse> {
  return postProjectAction(API_ROUTES.PROJECT_RESTORE, projectId);
}

/** Every invitation, newest first. Super Admin only. */
export async function fetchInvitations(): Promise<InvitationListResponse> {
  const res = await fetch(`${API_URL}${API_ROUTES.INVITATIONS}`, { credentials: "include" });
  return readJson(res, invitationListResponseSchema);
}

/** Invites a person to the app with no project. Super Admin only. 409: already an account, or already Pending. */
export async function createInvitation(body: CreateInvitationRequest): Promise<InvitationResponse> {
  const res = await fetch(`${API_URL}${API_ROUTES.INVITATIONS}`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return readJson(res, invitationResponseSchema);
}
