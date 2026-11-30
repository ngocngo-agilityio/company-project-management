import {
  API_ERROR,
  API_ROUTES,
  can,
  HTTP_STATUS,
  projectIdParamSchema,
  projectMemberParamSchema,
  updateMemberRequestSchema,
  type Action,
  type ApiError,
  type ProjectMember,
  type ProjectMemberListResponse,
  type Role,
} from "@board/shared";
import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from "fastify";
import type { MemberRefusal, MemberStore, StoredUser } from "../types/index.js";
import { compareMembers, validationMessage } from "../utils/index.js";

export interface MembersOptions {
  store: MemberStore;
  /** The signed-in person (memoised per request by the auth plugin), or null. */
  currentUser: (request: FastifyRequest, reply: FastifyReply) => Promise<StoredUser | null>;
}

const LAST_OWNER_MESSAGE = "A project needs at least one Owner. Make someone else an Owner first.";
const ARCHIVED_MESSAGE = "An archived project is read-only.";

/** Maps what the store refused to the answer. */
function refuse(reply: FastifyReply, refusal: MemberRefusal) {
  if (refusal === "not_found") return reply.code(HTTP_STATUS.NOT_FOUND).send({ error: API_ERROR.NOT_FOUND });
  return reply.code(HTTP_STATUS.CONFLICT).send({
    error: API_ERROR.CONFLICT,
    message: refusal === "archived" ? ARCHIVED_MESSAGE : LAST_OWNER_MESSAGE,
  });
}

function invalid(reply: FastifyReply, message: string) {
  return reply.code(HTTP_STATUS.BAD_REQUEST).send({ error: API_ERROR.VALIDATION_ERROR, message });
}

/**
 * `GET /api/projects/:id/members`, `PATCH` and `DELETE /api/projects/:id/members/:userId`. Registered inside
 * the auth plugin. All three use `access: "authenticated"`: the access hook knows only the Super Admin flag
 * and would refuse an Owner, so each handler looks up the caller's role in the project and calls `can()` itself.
 */
export const membersPlugin: FastifyPluginAsync<MembersOptions> = async (app, { store, currentUser }) => {
  /**
   * The caller's role in the project (`SUPER_ADMIN` for the Super Admin, who counts as Owner everywhere),
   * or null when the project is not theirs: the route then answers 404 and never reveals that it exists.
   */
  async function roleIn(projectId: string, user: StoredUser): Promise<Role | null> {
    if (user.isSuperAdmin) return "SUPER_ADMIN";
    return store.findRole(projectId, user.id);
  }

  app.get(
    API_ROUTES.PROJECT_MEMBERS,
    { config: { access: "authenticated" } },
    async (request, reply): Promise<ProjectMemberListResponse | ApiError> => {
      const user = await currentUser(request, reply);
      if (!user) return reply.code(HTTP_STATUS.UNAUTHORIZED).send({ error: API_ERROR.UNAUTHORIZED });
      const params = projectIdParamSchema.safeParse(request.params);
      if (!params.success) return invalid(reply, validationMessage(params.error));
      const role = await roleIn(params.data.id, user);
      if (!role) return reply.code(HTTP_STATUS.NOT_FOUND).send({ error: API_ERROR.NOT_FOUND });
      if (!can(role, "project:view")) return reply.code(HTTP_STATUS.FORBIDDEN).send({ error: API_ERROR.FORBIDDEN });
      const members = await store.listMembers(params.data.id);
      if (!members) return reply.code(HTTP_STATUS.NOT_FOUND).send({ error: API_ERROR.NOT_FOUND });
      return { members: [...members].sort(compareMembers) };
    },
  );

  app.patch(
    API_ROUTES.PROJECT_MEMBER,
    { config: { access: "authenticated" } },
    async (request, reply): Promise<ProjectMember | ApiError> => {
      const user = await currentUser(request, reply);
      if (!user) return reply.code(HTTP_STATUS.UNAUTHORIZED).send({ error: API_ERROR.UNAUTHORIZED });
      const params = projectMemberParamSchema.safeParse(request.params);
      if (!params.success) return invalid(reply, validationMessage(params.error));
      const body = updateMemberRequestSchema.safeParse(request.body);
      if (!body.success) return invalid(reply, validationMessage(body.error));
      const role = await roleIn(params.data.id, user);
      if (!role) return reply.code(HTTP_STATUS.NOT_FOUND).send({ error: API_ERROR.NOT_FOUND });
      if (!can(role, "member:manage")) return reply.code(HTTP_STATUS.FORBIDDEN).send({ error: API_ERROR.FORBIDDEN });
      const result = await store.changeRole(params.data.id, params.data.userId, body.data.role);
      if (result.result !== "ok") return refuse(reply, result.result);
      return result.member;
    },
  );

  app.delete(
    API_ROUTES.PROJECT_MEMBER,
    { config: { access: "authenticated" } },
    async (request, reply): Promise<void | ApiError> => {
      const user = await currentUser(request, reply);
      if (!user) return reply.code(HTTP_STATUS.UNAUTHORIZED).send({ error: API_ERROR.UNAUTHORIZED });
      const params = projectMemberParamSchema.safeParse(request.params);
      if (!params.success) return invalid(reply, validationMessage(params.error));
      const role = await roleIn(params.data.id, user);
      if (!role) return reply.code(HTTP_STATUS.NOT_FOUND).send({ error: API_ERROR.NOT_FOUND });
      // Leaving is your own membership; removing someone else needs `member:manage`.
      const action: Action = params.data.userId === user.id ? "member:leave" : "member:manage";
      if (!can(role, action)) return reply.code(HTTP_STATUS.FORBIDDEN).send({ error: API_ERROR.FORBIDDEN });
      const result = await store.removeMember(params.data.id, params.data.userId);
      if (result !== "ok") return refuse(reply, result);
      return reply.code(HTTP_STATUS.NO_CONTENT).send();
    },
  );
};
