export interface GoalGame {
  contest: number;
  seq: number;
  home_name: string;
  away_name: string;
  home_score: number | null;
  away_score: number | null;
  state: string | null;
  clock: string | null;
  events: unknown;
}

interface GoalEvent {
  minute: string;
  player: string | null;
  side: "home" | "away";
  penalty: boolean;
  ownGoal: boolean;
}

export interface GoalAlert {
  id: string;
  contest: number;
  seq: number;
  homeName: string;
  awayName: string;
  homeScore: number;
  awayScore: number;
  side: "home" | "away";
  goals: number;
  minute: string | null;
  player: string | null;
}

function goalEvents(value: unknown, side: "home" | "away"): GoalEvent[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return [];
    const event = item as Record<string, unknown>;
    if (event["type"] !== "gol" || event["side"] !== side) return [];
    return [{
      minute: typeof event["minute"] === "string" ? event["minute"] : "",
      player: typeof event["player"] === "string" ? event["player"] : null,
      side,
      penalty: event["penalty"] === true,
      ownGoal: event["ownGoal"] === true,
    }];
  });
}

const eventKey = (event: GoalEvent) => [event.minute, event.player, event.penalty, event.ownGoal].join("|");

/**
 * Detecta apenas aumentos de placar depois que uma partida começou.
 * A primeira carga não é comparada aqui: o componente a usa como referência,
 * evitando alertas de gols que já existiam quando a página foi aberta.
 */
export function detectGoalAlerts(previous: GoalGame[], next: GoalGame[]): GoalAlert[] {
  const before = new Map(previous.map((game) => [`${game.contest}:${game.seq}`, game]));
  const alerts: GoalAlert[] = [];

  for (const game of next) {
    const old = before.get(`${game.contest}:${game.seq}`);
    if (!old || (old.state !== "in" && game.state !== "in")) continue;
    if (game.home_score == null || game.away_score == null) continue;

    const oldHome = old.home_score ?? (old.state === "pre" ? 0 : null);
    const oldAway = old.away_score ?? (old.state === "pre" ? 0 : null);
    if (oldHome == null || oldAway == null) continue;

    for (const side of ["home", "away"] as const) {
      const oldScore = side === "home" ? oldHome : oldAway;
      const newScore = side === "home" ? game.home_score : game.away_score;
      const goals = newScore - oldScore;
      if (goals <= 0) continue;

      const oldEvents = new Set(goalEvents(old.events, side).map(eventKey));
      const event = goalEvents(game.events, side).filter((item) => !oldEvents.has(eventKey(item))).at(-1) ?? null;
      alerts.push({
        id: `${game.contest}:${game.seq}:${side}:${game.home_score}:${game.away_score}`,
        contest: game.contest,
        seq: game.seq,
        homeName: game.home_name,
        awayName: game.away_name,
        homeScore: game.home_score,
        awayScore: game.away_score,
        side,
        goals,
        minute: event?.minute || game.clock,
        player: event?.player ?? null,
      });
    }
  }
  return alerts;
}
