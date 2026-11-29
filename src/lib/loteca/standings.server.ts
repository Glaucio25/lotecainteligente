export interface Standing {
  id: string; name: string; logo: string | null; rank: number;
  points: number; played: number; wins: number; draws: number; losses: number;
  goalsFor: number; goalsAgainst: number; goalDifference: number;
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