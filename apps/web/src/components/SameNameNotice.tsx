import { TriangleAlert } from "lucide-react";
import { SAME_NAME_WARNING } from "../constants";

/** The soft warning under a project name field. The icon and the words say it, not the colour alone. */
export function SameNameNotice() {
  return (
    <span className="flex items-start gap-1">
      <TriangleAlert size={14} strokeWidth={1.8} aria-hidden className="mt-px shrink-0" />
      {SAME_NAME_WARNING}
    </span>
  );
}
