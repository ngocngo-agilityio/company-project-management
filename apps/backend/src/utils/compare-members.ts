import { compareNames } from "./compare-names.js";

export interface MemberSortKey {
  userId: string;
  name: string;
  role: "OWNER" | "MEMBER" | "OBSERVER";
}

const ROLE_ORDER = { OWNER: 0, MEMBER: 1, OBSERVER: 2 } as const;

/** Member list order: Owners, Members, Observers; each group by name, then by id so the order is stable. */
export function compareMembers(a: MemberSortKey, b: MemberSortKey): number {
  return (
    ROLE_ORDER[a.role] - ROLE_ORDER[b.role] ||
    compareNames(a.name, b.name) ||
    (a.userId < b.userId ? -1 : a.userId > b.userId ? 1 : 0)
  );
}
