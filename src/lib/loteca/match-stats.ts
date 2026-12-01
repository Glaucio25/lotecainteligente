export interface StatRow { label: string; home: string; away: string }
export interface MatchEvent { minute: string; type: string; text: string; side: "home" | "away" | null }
export interface MatchStats {
  state: string; detail: string; clock: string;
  homeName: string; awayName: string; homeScore: string; awayScore: string;
  stats: StatRow[]; events: MatchEvent[]; updatedAt: string; error: string | null;
}