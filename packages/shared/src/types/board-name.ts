import { z } from "zod";
import { BOARD_NAME_MAX, LIST_NAME_MAX } from "../constants/board-limits.js";

/** A name made of characters (code points, so an emoji is 1): trimmed, 1 to `max`, not unique. */
function nameSchema(max: number) {
  return z
    .string()
    .trim()
    .min(1)
    .refine((value) => [...value].length <= max, { message: `Too big: expected at most ${max} characters` });
}

/** A board name. Used to create a board. */
export const boardNameSchema = nameSchema(BOARD_NAME_MAX);
/** A list name. Used to create and to rename a list. */
export const listNameSchema = nameSchema(LIST_NAME_MAX);
