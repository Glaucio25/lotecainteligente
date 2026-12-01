import { expect, it } from "vitest";
import { interpretMatch } from "./interpret-match";
import type { MatchStats } from "./match-stats";

const match: MatchStats = { state: "in", detail: "Ao vivo", clock: "60′", homeName: "Mandante", awayName: "Visitante", homeScore: "1", awayScore: "1", stats: [], events: [], updatedAt: "2026-12-01T16:00:00Z", error: null };

it("identifies the side with more observed shots on target", () => {
  const factors = interpretMatch({ ...match, stats: [{ label: "Chutes no gol", home: "6", away: "2" }] });
  expect(factors.find((f) => f.title === "Ameaça ao gol")?.side).toBe("home");
});
it("does not interpret unavailable statistics as zero", () => {
  const factors = interpretMatch({ ...match, stats: [{ label: "Chutes no gol", home: "-", away: "2" }] });
  expect(factors.some((f) => f.title === "Ameaça ao gol")).toBe(false);
});
it("does not fabricate score evidence before kickoff", () => {
  expect(interpretMatch({ ...match, state: "pre", homeScore: "0", awayScore: "0" })).toEqual([]);
});
it("treats finished matches as retrospective, never as new pregame predictions", () => {
  const factor = interpretMatch({ ...match, state: "post", homeScore: "2", awayScore: "1" }).find((f) => f.title === "Resultado observado");
  expect(factor?.side).toBe("home");
});