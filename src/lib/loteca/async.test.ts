import { describe, expect, it } from "vitest";
import { mapConcurrent } from "./async";

describe("parallel prediction requests", () => {
  it("processes all 14 games, at most three at once", async () => {
    let active = 0, peak = 0;
    const result = await mapConcurrent(Array.from({ length: 14 }, (_, i) => i + 1), 3, async (seq) => {
      active++; peak = Math.max(peak, active);
      await new Promise((resolve) => setTimeout(resolve, 1));
      active--; return seq;
    });
    expect(result).toEqual(Array.from({ length: 14 }, (_, i) => i + 1));
    expect(peak).toBe(3);
  });
});