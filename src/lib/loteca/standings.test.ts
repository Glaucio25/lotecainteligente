import { describe, expect, it } from "vitest";
import { applyLive, type Standing } from "./standings.server";
const row = (id: string, rank: number, points: number): Standing => ({ id, name: id, logo: null, rank, points, played: 10, wins: 0, draws: 0, losses: 0, goalsFor: 10, goalsAgainst: 10, goalDifference: 0 });
describe("applyLive", () => {
  it("empate ao vivo soma 1 ponto para cada", () => {
    const r = applyLive([row("a", 1, 20), row("b", 2, 18)], [{ homeId: "a", awayId: "b", homeName: "A", awayName: "B", homeScore: 1, awayScore: 1, clock: "" }]);
    expect(r.find((x) => x.id === "a")?.points).toBe(21);
    expect(r.find((x) => x.id === "b")?.points).toBe(19);
  });
  it("vitória ao vivo soma 3 e reordena", () => {
    const r = applyLive([row("a", 1, 20), row("b", 2, 18)], [{ homeId: "a", awayId: "b", homeName: "A", awayName: "B", homeScore: 0, awayScore: 2, clock: "" }]);
    expect(r[0]?.id).toBe("b"); expect(r[0]?.points).toBe(21); expect(r[1]?.points).toBe(20);
  });
});
