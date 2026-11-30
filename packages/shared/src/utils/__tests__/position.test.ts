import { describe, expect, it } from "vitest";
import { POSITION_MIN_GAP, positionBetween } from "../position.js";

describe("positionBetween", () => {
  it("takes the middle of two neighbours", () => {
    expect(positionBetween(1, 2)).toBe(1.5);
    expect(positionBetween(1, 1.5)).toBe(1.25);
  });

  it("goes one before the first and one after the last", () => {
    expect(positionBetween(null, 1)).toBe(0);
    expect(positionBetween(3, null)).toBe(4);
  });

  it("answers 1 when there are no neighbours", () => {
    expect(positionBetween(null, null)).toBe(1);
  });

  it("asks for a renumber when the gap is too small", () => {
    expect(positionBetween(1, 1 + POSITION_MIN_GAP / 2)).toBeNull();
    expect(positionBetween(1, 1)).toBeNull();
  });

  it("asks for a renumber when the neighbours are in the wrong order", () => {
    expect(positionBetween(2, 1)).toBeNull();
  });

  it("still finds room right above the minimum gap", () => {
    const result = positionBetween(1, 1 + POSITION_MIN_GAP * 2);
    expect(result).toBeGreaterThan(1);
    expect(result).toBeLessThan(1 + POSITION_MIN_GAP * 2);
  });
});
