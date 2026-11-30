import { z } from "zod";

/** Path parameters of `GET /api/boards/:id` and `POST /api/boards/:id/lists`. */
export const boardIdParamSchema = z.object({ id: z.uuid() });
export type BoardIdParam = z.infer<typeof boardIdParamSchema>;

/** Path parameters of `PATCH /api/lists/:id`. */
export const listIdParamSchema = z.object({ id: z.uuid() });
export type ListIdParam = z.infer<typeof listIdParamSchema>;
