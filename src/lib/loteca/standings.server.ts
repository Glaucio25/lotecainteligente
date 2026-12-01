export interface Standing {
  id: string; name: string; logo: string | null; rank: number;
  points: number; played: number; wins: number; draws: number; losses: number;
  goalsFor: number; goalsAgainst: number; goalDifference: number;
  /** Partida em andamento que já está contando na tabela (provisória). */
  live?: { score: string; opponent: string; clock: string; delta: number };
}
export interface LiveGame { homeId: string; awayId: string; homeName: string; awayName: string; homeScore: number; awayScore: number; clock: string }

/** Aplica os jogos ao vivo como se terminassem agora: vitória 3, empate 1, derrota 0. */
export function applyLive(rows: Standing[], games: LiveGame[]): Standing[] {
  const map = new Map(rows.map((r) => [r.id, { ...r }]));
  for (const g of games) {
    const h = map.get(g.homeId), a = map.get(g.awayId);
    if (!h || !a) continue;
    const hp = g.homeScore > g.awayScore ? 3 : g.homeScore === g.awayScore ? 1 : 0;
    const ap = g.awayScore > g.homeScore ? 3 : g.homeScore === g.awayScore ? 1 : 0;
    for (const [t, pts, gf, ga, opp, score] of [[h, hp, g.homeScore, g.awayScore, g.awayName, `${g.homeScore}-${g.awayScore}`], [a, ap, g.awayScore, g.homeScore, g.homeName, `${g.awayScore}-${g.homeScore}`]] as const) {
      t.points += pts; t.played += 1; t.goalsFor += gf; t.goalsAgainst += ga; t.goalDifference = t.goalsFor - t.goalsAgainst;
      if (pts === 3) t.wins += 1; else if (pts === 1) t.draws += 1; else t.losses += 1;
      t.live = { score, opponent: opp, clock: g.clock, delta: 0 };
    }
  }
  const sorted = [...map.values()].sort((x, y) => y.points - x.points || y.wins - x.wins || y.goalDifference - x.goalDifference || y.goalsFor - x.goalsFor || x.rank - y.rank);
  return sorted.map((r, i) => ({ ...r, ...(r.live ? { live: { ...r.live, delta: r.rank - (i + 1) } } : {}), rank: i + 1 }));
}

const liveCache = new Map<string, { until: number; games: LiveGame[] }>();
const livePending = new Map<string, Promise<LiveGame[]>>();
async function liveGames(slug: string): Promise<LiveGame[]> {
  const running = livePending.get(slug);
  if (running) return running;
  const request = loadLiveGames(slug).finally(() => livePending.delete(slug));
  livePending.set(slug, request);
  return request;
}
async function loadLiveGames(slug: string): Promise<LiveGame[]> {
  const c = liveCache.get(slug);
  if (c && c.until > Date.now()) return c.games;
  try {
    const r = await fetch(`https://site.api.espn.com/apis/site/v2/sports/soccer/${slug}/scoreboard`, { headers: { "User-Agent": "Mozilla/5.0 (LotecaInteligente)", Accept: "application/json" }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error(`Scoreboard HTTP ${r.status}`);
    const j = await r.json() as any;
    const games: LiveGame[] = [];
    for (const e of j.events ?? []) {
      if (e.status?.type?.state !== "in") continue;
      const cs = e.competitions?.[0]?.competitors ?? [];
      const h = cs.find((x: any) => x.homeAway === "home"), a = cs.find((x: any) => x.homeAway === "away");
      if (!h || !a) continue;
      games.push({ homeId: String(h.team.id), awayId: String(a.team.id), homeName: h.team.shortDisplayName ?? h.team.displayName, awayName: a.team.shortDisplayName ?? a.team.displayName,
        homeScore: Number(h.score ?? 0), awayScore: Number(a.score ?? 0), clock: e.status?.type?.shortDetail ?? "" });
    }
    liveCache.set(slug, { until: Date.now() + 10000, games });
    return games;
  } catch (error) { console.error("Jogos ao vivo", error); return c?.games ?? []; }
}

/** Classificação oficial + jogos em andamento contando provisoriamente. */
export async function liveStandings(slug: string): Promise<LeagueTable & { liveCount: number }> {
  const [table, games] = await Promise.all([standings(slug), liveGames(slug)]);
  if (!games.length || !table.rows.length) return { ...table, liveCount: 0 };
  return { ...table, rows: applyLive(table.rows, games), liveCount: games.length, updatedAt: new Date().toISOString() };
}
export interface LeagueTable { season: number; rows: Standing[]; updatedAt: string; error: string | null }
const cache = new Map<string, { until: number; data: LeagueTable }>();
const pending = new Map<string, Promise<LeagueTable>>();

export async function standings(slug: string): Promise<LeagueTable> {
  const cached = cache.get(slug);
  if (cached && cached.until > Date.now()) return cached.data;
  const running = pending.get(slug);
  if (running) return running;
  const request = (async () => {
    try {
      const response = await fetch(`https://site.api.espn.com/apis/v2/sports/soccer/${slug}/standings`, {
        headers: { "User-Agent": "Mozilla/5.0 (LotecaInteligente)", Accept: "application/json" },
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) throw new Error(`Standings HTTP ${response.status}`);
      const json = await response.json() as any;
      const rows: Standing[] = [];
      for (const child of json.children ?? []) for (const entry of child.standings?.entries ?? []) {
        const stat = (name: string) => Number(entry.stats?.find((s: any) => s.name === name)?.value ?? 0);
        rows.push({ id: String(entry.team.id), name: entry.team.displayName, logo: entry.team.logos?.[0]?.href ?? null,
          rank: stat("rank"), points: stat("points"), played: stat("gamesPlayed"), wins: stat("wins"), draws: stat("ties"), losses: stat("losses"),
          goalsFor: stat("pointsFor"), goalsAgainst: stat("pointsAgainst"), goalDifference: stat("pointDifferential") });
      }
      if (!rows.length) throw new Error("Empty standings");
      const data = { season: Number(json.season?.year ?? new Date().getUTCFullYear()), rows: rows.sort((a, b) => a.rank - b.rank), updatedAt: new Date().toISOString(), error: null };
      cache.set(slug, { until: Date.now() + 300000, data });
      return data;
    } catch (error) {
      console.error("Classificação", error);
      return { season: cached?.data.season ?? new Date().getUTCFullYear(), rows: cached?.data.rows ?? [], updatedAt: cached?.data.updatedAt ?? "", error: "A fonte da classificação está indisponível. Tente novamente em instantes." };
    } finally { pending.delete(slug); }
  })();
  pending.set(slug, request);
  return request;
}