import { z } from "zod";
import { boardNameSchema } from "./board-name.js";

/** Body of `POST /api/projects/:id/boards`. The board starts with the default lists. */
export const createBoardRequestSchema = z.object({ name: boardNameSchema });
export type CreateBoardRequest = z.infer<typeof createBoardRequestSchema>;
