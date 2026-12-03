import { expect, it } from "vitest";
import { caixaCheckSeconds, LIVE_POLL_MS, LIVE_SOURCE_SECONDS, nextContestNumber } from "./update-policy";

it("polls the visible contest and central source every three seconds during live games", () => {
  expect(LIVE_POLL_MS).toBe(3000);
  expect(LIVE_SOURCE_SECONDS).toBe(3);
});

it("advances to the next official schedule even before the previous result is published", () => {
  expect(nextContestNumber(1284, 1285, 1286, 14)).toBe(1286);
});
it("accepts the real 1286 schedule independently of the unavailable results endpoint", () => {
  expect(nextContestNumber(1285, 0, 1286, 14)).toBe(1286);
});
it("never invents the next contest from a missing or incomplete schedule", () => {
  expect(nextContestNumber(1284, 1285, undefined, 0)).toBe(1285);
  expect(nextContestNumber(1284, 1285, 1286, 13)).toBe(1285);
});
it("checks Caixa more frequently once the round has ended", () => {
  expect(caixaCheckSeconds(true)).toBe(60);
  expect(caixaCheckSeconds(false)).toBe(1800);
});