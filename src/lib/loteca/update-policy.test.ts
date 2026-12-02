import { expect, it } from "vitest";
import { caixaCheckSeconds, nextContestNumber } from "./update-policy";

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