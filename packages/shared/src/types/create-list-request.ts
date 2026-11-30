import { z } from "zod";
import { listNameSchema } from "./board-name.js";

/** Body of `POST /api/boards/:id/lists`. The list goes last. `isFinished` defaults to false. */
export const createListRequestSchema = z.object({
  name: listNameSchema,
  isFinished: z.boolean().optional(),
});
export type CreateListRequest = z.infer<typeof createListRequestSchema>;
