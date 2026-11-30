export interface StatRow { label: string; home: string; away: string }
export interface MatchEvent { minute: string; type: string; text: string; side: "home" | "away" | null }
export interface MatchStats {
  state: string; detail: string; clock: string;
  homeName: string; awayName: string; homeScore: string; awayScore: string;
  stats: StatRow[]; events: MatchEvent[]; updatedAt: string; error: string | null;
}
const LABELS: [string, string, boolean?][] = [
  ["possessionPct", "Posse de bola (%)"], ["totalShots", "Finalizações"], ["shotsOnTarget", "Chutes no gol"],
  ["blockedShots", "Chutes bloqueados"], ["wonCorners", "Escanteios"], ["offsides", "Impedimentos"],
  ["foulsCommitted", "Faltas"], ["yellowCards", "Cartões amarelos"], ["redCards", "Cartões vermelhos"],
  ["saves", "Defesas do goleiro"], ["totalPasses", "Passes"], ["accuratePasses", "Passes certos"],
  ["passPct", "Precisão de passe (%)", true], ["totalCrosses", "Cruzamentos"], ["totalTackles", "Desarmes"],
  ["interceptions", "Interceptações"], ["totalClearance", "Cortes"],
];
const TYPES: Record<string, string> = { Goal: "gol", "Goal - Header": "gol", "Penalty - Scored": "gol", "Own Goal": "gol", "Yellow Card": "amarelo", "Red Card": "vermelho", Substitution: "substituição", Halftime: "intervalo", "End Regular Time": "fim" };
function pt(t: string): string {
  return t
    .replace(/^Goal!/, "Gol!").replace(/^Own Goal by/, "Gol contra de")
    .replace(/ is shown the (yellow|red) card.*$/, (_m, c: string) => ` recebe cartão ${c === "red" ? "vermelho" : "amarelo"}.`)
    .replace(/^Substitution, (.+?)\. (.+?) replaces (.+?)(?: because of an injury)?\.$/, "Substituição, $1: entra $2, sai $3.")
    .replace(/^Halftime.*$/, "Intervalo").replace(/^End Regular Time.*$/, "Fim do tempo regular")
    .replace(/ left footed shot/, " chute de pé esquerdo").replace(/ right footed shot/, " chute de pé direito").replace(/ header/, " cabeceio")
    .replace(/\bAssisted by\b/, "Assistência de").replace(/ converts the penalty/, " converte o pênalti");
}
const cache = new Map<string, { until: number; data: MatchStats }>();

export async function matchStats(eventId: string): Promise<MatchStats> {
  const hit = cache.get(eventId);
  if (hit && hit.until > Date.now()) return hit.data;
  try {
    const res = await fetch(`https://site.api.espn.com/apis/site/v2/sports/soccer/all/summary?event=${encodeURIComponent(eventId)}`, {
      headers: { "User-Agent": "Mozilla/5.0 (LotecaInteligente)", Accept: "application/json" }, signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`Summary HTTP ${res.status}`);
    const j = await res.json() as any;
    const comp = j.header?.competitions?.[0];
    const home = comp?.competitors?.find((c: any) => c.homeAway === "home");
    const away = comp?.competitors?.find((c: any) => c.homeAway === "away");
    const teams = (j.boxscore?.teams ?? []) as any[];
    const tStats = (id: string) => new Map<string, string>((teams.find((t) => String(t.team?.id) === id)?.statistics ?? []).map((s: any) => [s.name, String(s.displayValue)]));
    const hs = tStats(String(home?.team?.id ?? home?.id)), as = tStats(String(away?.team?.id ?? away?.id));
    const fmt = (v: string | undefined, pct?: boolean) => v == null ? "-" : pct ? `${Math.round(Number(v) * 100)}` : v;
    const stats = LABELS.filter(([k]) => hs.has(k) || as.has(k)).map(([k, label, pct]) => ({ label, home: fmt(hs.get(k), pct), away: fmt(as.get(k), pct) }));
    const homeId = String(home?.team?.id ?? home?.id ?? "");
    const events: MatchEvent[] = ((j.keyEvents ?? []) as any[]).filter((e) => TYPES[e.type?.text]).map((e) => ({
      minute: e.clock?.displayValue ?? "", type: TYPES[e.type?.text] ?? "", text: pt(e.text ?? e.type?.text ?? ""),
      side: e.team?.id ? (String(e.team.id) === homeId ? "home" : "away") : null,
    }));
    const st = comp?.status ?? j.header?.competitions?.[0]?.status;
    const data: MatchStats = {
      state: st?.type?.state ?? "pre", detail: st?.type?.shortDetail ?? "", clock: st?.displayClock ?? "",
      homeName: home?.team?.displayName ?? "", awayName: away?.team?.displayName ?? "",
      homeScore: String(home?.score ?? "-"), awayScore: String(away?.score ?? "-"),
      stats, events, updatedAt: new Date().toISOString(), error: null,
    };
    cache.set(eventId, { until: Date.now() + (data.state === "in" ? 20000 : 600000), data });
    if (cache.size > 60) { const first = cache.keys().next().value; if (first) cache.delete(first); }
    return data;
  } catch (error) {
    console.error("Estatísticas", error);
    if (hit) return { ...hit.data, error: "Fonte indisponível no momento; mostrando os últimos dados recebidos." };
    return { state: "", detail: "", clock: "", homeName: "", awayName: "", homeScore: "-", awayScore: "-", stats: [], events: [], updatedAt: "", error: "Não foi possível carregar as estatísticas agora. Tente novamente em instantes." };
  }
}
