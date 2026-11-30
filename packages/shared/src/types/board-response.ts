import { z } from "zod";

/** A list as `POST /api/boards/:id/lists` and `PATCH /api/lists/:id` answer it. */
export const listSchema = z.object({
  id: z.uuid(),
  boardId: z.uuid(),
  name: z.string(),
  position: z.number(),
  isFinished: z.boolean(),
  archivedAt: z.iso.datetime().nullable(),
});
export type List = z.infer<typeof listSchema>;

/** A card on the board. Only what the board shows; the card stories add more. `dueDate` is `YYYY-MM-DD`. */
export const boardCardSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  priority: z.enum(["LOW", "MEDIUM", "HIGH"]),
  dueDate: z.string().nullable(),
  position: z.number(),
});
export type BoardCard = z.infer<typeof boardCardSchema>;

/** Answer of `GET /api/boards/:id` and `POST /api/projects/:id/boards`: lists and cards that are not archived, by position. */
export const boardResponseSchema = z.object({
  id: z.uuid(),
  projectId: z.uuid(),
  name: z.string(),
  lists: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      position: z.number(),
      isFinished: z.boolean(),
      cards: z.array(boardCardSchema),
    }),
  ),
});
export type BoardResponse = z.infer<typeof boardResponseSchema>;
