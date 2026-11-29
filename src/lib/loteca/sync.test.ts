import { expect, it } from "vitest";
import { canPredict, parseHistory } from "./sync.server";
it("excludes games played after the prediction cutoff", () => {
  const event = (date: string) => ({ date, competitions: [{ status: { type: { completed: true } }, competitors: [
    { team: { id: "1" }, score: { value: 2 }, homeAway: "home" },
    { team: { id: "2" }, score: { value: 1 }, homeAway: "away" },
  ] }] });
  expect(parseHistory({ events: [event("2026-11-27T20:00Z"), event("2026-11-29T20:00Z")] }, "1", Date.parse("2026-11-28T19:00Z"))).toEqual([
    { date: "2026-11-27T20:00Z", isHome: true, gf: 2, ga: 1, oppId: "2" },
  ]);
});
it("preserves live and finished predictions even if kickoff metadata is wrong", () => {
  const now = Date.parse("2026-11-29T17:00Z");
  expect(canPredict("2026-11-29T19:00Z", "in", now)).toBe(false);
  expect(canPredict("2026-11-29T19:00Z", "post", now)).toBe(false);
  expect(canPredict("2026-11-29T19:00Z", "pre", now)).toBe(true);
});