import {
  API_ERROR,
  API_ROUTES,
  boardIdParamSchema,
  can,
  createBoardRequestSchema,
  createListRequestSchema,
  HTTP_STATUS,
  listIdParamSchema,
  projectIdParamSchema,
  updateListRequestSchema,
  type Action,
  type ApiError,
  type BoardResponse,
  type List,
  type Role,
} from "@board/shared";
import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from "fastify";
import type { BoardRefusal, BoardStore, StoredBoard, StoredList, StoredUser } from "../types/index.js";
import { validationMessage } from "../utils/index.js";

export interface BoardsOptions {
  store: BoardStore;
  /** The signed-in person (memoised per request by the auth plugin), or null. */
  currentUser: (request: FastifyRequest, reply: FastifyReply) => Promise<StoredUser | null>;
}

const CONFLICT_MESSAGES = {
  archived: "An archived project is read-only.",
  board_archived: "An archived board is read-only.",
  list_archived: "An archived list can only be restored.",
  last_finished: "A board needs at least one Finished list.",
} as const;
const INVALID_NEIGHBOURS_MESSAGE = "prevId and nextId must be other lists of the same board, in order.";

/** Maps what the store refused to the answer. */
function refuse(reply: FastifyReply, refusal: BoardRefusal) {
  if (refusal === "forbidden") return reply.code(HTTP_STATUS.FORBIDDEN).send({ error: API_ERROR.FORBIDDEN });
  if (refusal === "not_found") return reply.code(HTTP_STATUS.NOT_FOUND).send({ error: API_ERROR.NOT_FOUND });
  if (refusal === "invalid") {
    return reply
      .code(HTTP_STATUS.BAD_REQUEST)
      .send({ error: API_ERROR.VALIDATION_ERROR, message: INVALID_NEIGHBOURS_MESSAGE });
  }
  return reply.code(HTTP_STATUS.CONFLICT).send({ error: API_ERROR.CONFLICT, message: CONFLICT_MESSAGES[refusal] });
}

function invalid(reply: FastifyReply, message: string) {
  return reply.code(HTTP_STATUS.BAD_REQUEST).send({ error: API_ERROR.VALIDATION_ERROR, message });
}

const toBoardResponse = (board: StoredBoard): BoardResponse => board;

const toListResponse = (list: StoredList): List => ({
  ...list,
  archivedAt: list.archivedAt ? list.archivedAt.toISOString() : null,
});

/**
 * `POST /api/projects/:id/boards`, `GET /api/boards/:id`, `POST /api/boards/:id/lists` and
 * `PATCH /api/lists/:id`. Registered inside the auth plugin. All use `access: "authenticated"`: the access
 * hook knows only the Super Admin flag and would refuse an Owner, so each handler finds the project of the
 * board or list, looks up the caller's role there and calls `can()` itself.
 */
export const boardsPlugin: FastifyPluginAsync<BoardsOptions> = async (app, { store, currentUser }) => {
  /** The caller's role in the project (`SUPER_ADMIN` counts as Owner everywhere), or null when it is not theirs. */
  async function roleIn(projectId: string | null, user: StoredUser): Promise<Role | null> {
    if (projectId === null) return null;
    if (user.isSuperAdmin) return "SUPER_ADMIN";
    return store.findRole(projectId, user.id);
  }

  const guard = (user: StoredUser, action: Action) => ({ userId: user.id, isSuperAdmin: user.isSuperAdmin, action });

  /** The role when the caller may do `action` there. Otherwise sends 404 or 403 and returns null. */
  async function allow(reply: FastifyReply, projectId: string | null, user: StoredUser, action: Action) {
    const role = await roleIn(projectId, user);
    if (!role) {
      reply.code(HTTP_STATUS.NOT_FOUND).send({ error: API_ERROR.NOT_FOUND });
      return false;
    }
    if (!can(role, action)) {
      reply.code(HTTP_STATUS.FORBIDDEN).send({ error: API_ERROR.FORBIDDEN });
      return false;
    }
    return true;
  }

  app.post(
    API_ROUTES.PROJECT_BOARDS,
    { config: { access: "authenticated" } },
    async (request, reply): Promise<BoardResponse | ApiError> => {
      const user = await currentUser(request, reply);
      if (!user) return reply.code(HTTP_STATUS.UNAUTHORIZED).send({ error: API_ERROR.UNAUTHORIZED });
      const params = projectIdParamSchema.safeParse(request.params);
      if (!params.success) return invalid(reply, validationMessage(params.error));
      const body = createBoardRequestSchema.safeParse(request.body);
      if (!body.success) return invalid(reply, validationMessage(body.error));
      if (!(await allow(reply, params.data.id, user, "board:create"))) return reply;
      const result = await store.createBoard(params.data.id, body.data.name, guard(user, "board:create"));
      if (result.result !== "ok") return refuse(reply, result.result);
      return reply.code(HTTP_STATUS.CREATED).send(toBoardResponse(result.board));
    },
  );

  app.get(
    API_ROUTES.BOARD,
    { config: { access: "authenticated" } },
    async (request, reply): Promise<BoardResponse | ApiError> => {
      const user = await currentUser(request, reply);
      if (!user) return reply.code(HTTP_STATUS.UNAUTHORIZED).send({ error: API_ERROR.UNAUTHORIZED });
      const params = boardIdParamSchema.safeParse(request.params);
      if (!params.success) return invalid(reply, validationMessage(params.error));
      if (!(await allow(reply, await store.projectOfBoard(params.data.id), user, "board:view"))) return reply;
      const board = await store.getBoard(params.data.id);
      if (!board) return reply.code(HTTP_STATUS.NOT_FOUND).send({ error: API_ERROR.NOT_FOUND });
      return toBoardResponse(board);
    },
  );

  app.post(
    API_ROUTES.BOARD_LISTS,
    { config: { access: "authenticated" } },
    async (request, reply): Promise<List | ApiError> => {
      const user = await currentUser(request, reply);
      if (!user) return reply.code(HTTP_STATUS.UNAUTHORIZED).send({ error: API_ERROR.UNAUTHORIZED });
      const params = boardIdParamSchema.safeParse(request.params);
      if (!params.success) return invalid(reply, validationMessage(params.error));
      const body = createListRequestSchema.safeParse(request.body);
      if (!body.success) return invalid(reply, validationMessage(body.error));
      if (!(await allow(reply, await store.projectOfBoard(params.data.id), user, "list:manage"))) return reply;
      const result = await store.addList(
        params.data.id,
        {
          name: body.data.name,
          isFinished: body.data.isFinished ?? false,
        },
        guard(user, "list:manage"),
      );
      if (result.result !== "ok") return refuse(reply, result.result);
      return reply.code(HTTP_STATUS.CREATED).send(toListResponse(result.list));
    },
  );

  app.patch(
    API_ROUTES.LIST,
    { config: { access: "authenticated" } },
    async (request, reply): Promise<List | ApiError> => {
      const user = await currentUser(request, reply);
      if (!user) return reply.code(HTTP_STATUS.UNAUTHORIZED).send({ error: API_ERROR.UNAUTHORIZED });
      const params = listIdParamSchema.safeParse(request.params);
      if (!params.success) return invalid(reply, validationMessage(params.error));
      const body = updateListRequestSchema.safeParse(request.body);
      if (!body.success) return invalid(reply, validationMessage(body.error));
      if (!(await allow(reply, await store.projectOfList(params.data.id), user, "list:manage"))) return reply;
      const { prevId, nextId, ...rest } = body.data;
      const result = await store.updateList(
        params.data.id,
        {
          ...rest,
          ...(prevId !== undefined && nextId !== undefined ? { move: { prevId, nextId } } : {}),
        },
        guard(user, "list:manage"),
      );
      if (result.result !== "ok") return refuse(reply, result.result);
      return toListResponse(result.list);
    },
  );
};
