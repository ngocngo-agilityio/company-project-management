import { z } from "zod";
import { listNameSchema } from "./board-name.js";

/**
 * Body of `PATCH /api/lists/:id`. Every field is optional but at least one is needed. To reorder, send both
 * `prevId` and `nextId`: the lists now before and after the drop spot, null at the start or the end (not
 * both null). The server works out the new position.
 */
export const updateListRequestSchema = z
  .object({
    name: listNameSchema.optional(),
    isFinished: z.boolean().optional(),
    /** true archives the list, false restores it. */
    archived: z.boolean().optional(),
    prevId: z.uuid().nullable().optional(),
    nextId: z.uuid().nullable().optional(),
  })
  .strict()
  .superRefine((body, ctx) => {
    const reorders = body.prevId !== undefined || body.nextId !== undefined;
    if (reorders && (body.prevId === undefined || body.nextId === undefined)) {
      ctx.addIssue({ code: "custom", message: "prevId and nextId go together" });
    } else if (reorders && body.prevId === null && body.nextId === null) {
      ctx.addIssue({ code: "custom", message: "prevId and nextId cannot both be null" });
    }
    if (reorders && body.archived === true) {
      ctx.addIssue({ code: "custom", message: "An archived list cannot be reordered in the same request" });
    }
    const touches = reorders || body.name !== undefined || body.isFinished !== undefined || body.archived !== undefined;
    if (!touches) ctx.addIssue({ code: "custom", message: "Send at least one field to change" });
  });
export type UpdateListRequest = z.infer<typeof updateListRequestSchema>;
