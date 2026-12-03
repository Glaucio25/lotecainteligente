import { describe, expect, it } from "vitest";
import { detectGoalAlerts, type GoalGame } from "./goals";

function game(overrides: Partial<GoalGame> = {}): GoalGame {
  return {
    contest: 1286,
    seq: 1,
    home_name: "Time da Casa",
    away_name: "Time Visitante",
    home_score: 0,
    away_score: 0,
    state: "in",
    clock: "20'",
    events: [],
    ...overrides,
  };
}

describe("detecção de gols", () => {
  it("não alerta gols que já estavam no placar da primeira consulta", () => {
    expect(detectGoalAlerts([], [game({ home_score: 2 })])).toEqual([]);
  });

  it("identifica o jogo, o lado e o lance quando o placar aumenta", () => {
    const previous = [game({ home_score: 1, away_score: 1 })];
    const next = [game({
      home_score: 1,
      away_score: 2,
      clock: "88'",
      events: [{ type: "gol", side: "away", minute: "88'", player: "Jogador Real" }],
    })];

    expect(detectGoalAlerts(previous, next)).toEqual([
      expect.objectContaining({
        contest: 1286,
        seq: 1,
        side: "away",
        goals: 1,
        homeScore: 1,
        awayScore: 2,
        minute: "88'",
        player: "Jogador Real",
      }),
    ]);
  });

  it("avisa o primeiro gol ao passar de a jogar para ao vivo", () => {
    const previous = [game({ state: "pre", home_score: null, away_score: null })];
    const next = [game({ home_score: 1, away_score: 0 })];
    expect(detectGoalAlerts(previous, next)).toHaveLength(1);
  });

  it("não confunde correção de placar ou empate mantido com gol novo", () => {
    expect(detectGoalAlerts([game({ home_score: 2 })], [game({ home_score: 1 })])).toEqual([]);
    expect(detectGoalAlerts([game()], [game()])).toEqual([]);
  });

  it("separa dois gols de lados diferentes recebidos na mesma consulta", () => {
    const alerts = detectGoalAlerts([game()], [game({ home_score: 1, away_score: 1 })]);
    expect(alerts.map((alert) => alert.side)).toEqual(["home", "away"]);
  });
});
