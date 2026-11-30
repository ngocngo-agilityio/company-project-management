/** Below this gap two neighbours have no room left for a position between them: renumber the board first. */
export const POSITION_MIN_GAP = 1e-6;

/**
 * The `position` for an item dropped between two neighbours, the same rule for lists and cards.
 * `prev` is the position of the item before the drop spot and `next` the one after it; null means there is
 * none on that side (start or end). Start gives `next - 1`, end gives `prev + 1`, between gives the middle.
 * Returns null when the two neighbours are closer than `POSITION_MIN_GAP` (or in the wrong order): the
 * caller renumbers the siblings 1, 2, 3... and calls again. With no neighbours at all the answer is 1.
 */
export function positionBetween(prev: number | null, next: number | null): number | null {
  if (prev === null && next === null) return 1;
  if (prev === null) return (next as number) - 1;
  if (next === null) return prev + 1;
  if (next - prev < POSITION_MIN_GAP) return null;
  return (prev + next) / 2;
}
