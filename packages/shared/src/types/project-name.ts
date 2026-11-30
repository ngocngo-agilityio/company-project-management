import { z } from "zod";
import { PROJECT_NAME_MAX } from "../constants/project-defaults.js";

/** A project name: trimmed, 1 to `PROJECT_NAME_MAX` characters, not unique. Used to create and to rename. */
export const projectNameSchema = z
  .string()
  .trim()
  .min(1)
  // Counted in characters (code points), so an emoji is 1, not 2.
  .refine((value) => [...value].length <= PROJECT_NAME_MAX, {
    message: `Too big: expected at most ${PROJECT_NAME_MAX} characters`,
  });
