import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { brDate, findMatch, type Candidate } from "./match";
import { MODEL_VERSION, predict, resultFromScore, type MatchRec } from "./model";
import { mapConcurrent } from "./async";
import { standings } from "./standings.server";
import { caixaCheckSeconds, LIVE_SOURCE_SECONDS, nextContestNumber } from "./update-policy";

type DB = SupabaseClient<Database>;
const CAIXA = "https://servicebus2.caixa.gov.br/portaldeloterias/api/loteca";
const ESPN = "https://site.api.espn.com/apis/site/v2/sports/soccer";
const UA = { "User-Agent": "Mozilla/5.0 (LotecaInteligente)", Accept: "application/json", Referer: "https://loterias.caixa.gov.br/" };
const LEAGUE_SLUG: Record<string, string> = {
  "630": "bra.1", "4007": "bra.2", "700": "eng.1", "740": "esp.1", "730": "ita.1", "720": "ger.1",
  "710": "fra.1", "715": "por.1", "725": "ned.1", "745": "arg.1", "3914": "eng.2", "783": "conmebol.libertadores",
};

async function getJson(url: string, timeoutMs = 12000): Promise<any> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(url, { headers: UA, signal: ctrl.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status} em ${new URL(url).host}`);
    return await r.json();
  } finally { clearTimeout(t); }
}

const brToIso = (s?: string | null) => {
  if (!s) return null; const m = s.match(/(\d{2})\/(\d{2})\/(\d{4})/); return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
};

async function log(db: DB, source: string, ok: boolean, message: string) {
  await db.from("sync_log").insert({ source, ok, message: message.slice(0, 500) });
}

/** Cache centralizado, com consultas mais frequentes durante jogos e entre concursos. */
export async function syncInterval(db: DB): Promise<number> {
  const now = Date.now();
  const { data } = await db.from("loteca_games").select("contest,state,kickoff,game_date").order("contest", { ascending: false }).limit(28);
  const rows = data ?? [];
  if (rows.some((g) => g.state === "in")) return LIVE_SOURCE_SECONDS;
  if (rows.some((g) => g.kickoff && Math.abs(new Date(g.kickoff).getTime() - now) < 3 * 3600e3 && g.state !== "post")) return 60;
  const recentRound = rows.filter((g) => g.contest === rows[0]?.contest);
  if (recentRound.length === 14 && recentRound.every((g) => g.state === "post")) return 60;
  const today = brDate(new Date().toISOString());
  if (rows.some((g) => g.game_date === today)) return 300;
  return 1800;
}

let runningSync: Promise<boolean> | null = null;
export async function maybeSync(db: DB, force = false): Promise<boolean> {
  if (runningSync) return runningSync;
  const request = performSync(db, force).finally(() => { runningSync = null; });
  runningSync = request;
  return request;
}

async function performSync(db: DB, force: boolean) {
  const interval = force ? LIVE_SOURCE_SECONDS : await syncInterval(db);
  const { data: claimed } = await db.rpc("try_claim_sync", { _key: "main", _min_seconds: interval });
  if (!claimed) return false;
  const errors: string[] = [];
  const [{ data: official }, { data: latest }] = await Promise.all([
    db.from("contests").select("number,updated_at,official_published").order("number", { ascending: false }).limit(1).maybeSingle(),
    db.from("sync_log").select("created_at").eq("source", "caixa").order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const lastCaixa = latest?.created_at ?? official?.updated_at;
  const { data: roundGames } = official ? await db.from("loteca_games").select("state,official_result").eq("contest", official.number) : { data: [] };
  const roundEnded = (roundGames?.length ?? 0) === 14 && (roundGames ?? []).every((g) => g.state === "post" || g.official_result != null);
  // Official schedule changes slowly; do not retry a blocked source every live tick.
  if (!lastCaixa || Date.now() - new Date(lastCaixa).getTime() > caixaCheckSeconds(roundEnded || !official?.official_published) * 1000) {
    try { await syncCaixa(db); await log(db, "caixa", true, "ok"); }
    catch (e) { errors.push(`Caixa: ${(e as Error).message}`); await log(db, "caixa", false, (e as Error).message); }
  }
  try { await syncSports(db); } catch (e) { errors.push(`Placares: ${(e as Error).message}`); }
  try { await syncPredictions(db); } catch (e) { errors.push(`Prognósticos: ${(e as Error).message}`); }
  const today = new Date().toISOString().slice(0, 10);
  const { data: st } = await db.from("sync_state").select("requests_today,requests_day").eq("key", "main").single();
  const reqs = (st?.requests_day === today ? st.requests_today : 0) + 1;
  await db.from("sync_state").update({
    ...(errors.length ? {} : { last_ok: new Date().toISOString() }),
    last_error: errors.length ? errors.join(" | ") : null,
    requests_today: reqs, requests_day: today,
  }).eq("key", "main");
  await log(db, "sync", !errors.length, errors.join(" | ") || "ok");
  return true;
}

// ---------- Caixa (fonte oficial) ----------
async function saveResultContest(db: DB, r: any) {
  await db.from("contests").upsert({
    number: r.numero, draw_date: brToIso(r.dataApuracao), status: "apurado",
    official_published: true, results_official: true, updated_at: new Date().toISOString(),
  });
  const games = (r.listaResultadoEquipeEsportiva ?? []).map((g: any) => ({
    contest: r.numero, seq: g.nuSequencial, home_name: g.nomeEquipeUm, away_name: g.nomeEquipeDois,
    game_date: brToIso(g.dtJogo), official_home_goals: g.nuGolEquipeUm, official_away_goals: g.nuGolEquipeDois,
    official_result: resultFromScore(g.nuGolEquipeUm, g.nuGolEquipeDois), league_name: g.nomeCampeonato || null,
  }));
  for (const g of games) {
    const { data: ex } = await db.from("loteca_games").select("seq").eq("contest", g.contest).eq("seq", g.seq).maybeSingle();
    if (ex) {
      await db.from("loteca_games").update({
        official_home_goals: g.official_home_goals, official_away_goals: g.official_away_goals, official_result: g.official_result,
      }).eq("contest", g.contest).eq("seq", g.seq);
    } else await db.from("loteca_games").insert(g);
  }
}

async function syncCaixa(db: DB) {
  // The schedule must not wait for or depend on availability of the results endpoint.
  const [result, schedule] = await Promise.allSettled([getJson(CAIXA), getJson(`${CAIXA}/programacao`)]);
  const last = result.status === "fulfilled" ? result.value : null;
  const { data: previousResult } = await db.from("contests").select("number").eq("results_official", true).order("number", { ascending: false }).limit(1).maybeSingle();
  if (last) await saveResultContest(db, last);

  // Histórico: completa até 8 concursos anteriores (1 por sincronização)
  if (schedule.status === "rejected") throw schedule.reason;
  const prog = schedule.value;
  const p = Array.isArray(prog) ? prog[0] : prog;
  const progNum: number | undefined = p?.nuConcurso ?? p?.listaJogos?.[0]?.nuConcurso;
  const lastNumber = Number(last?.numero ?? previousResult?.number ?? 0);
  const announcedNext = Number(last?.numeroConcursoProximo ?? 0);
  const nextNum = nextContestNumber(lastNumber, announcedNext, progNum == null ? undefined : Number(progNum), p?.listaJogos?.length ?? 0);
  if (!Number.isInteger(nextNum) || nextNum <= lastNumber) throw new Error("Programação oficial não confirmada nesta consulta.");
  const published = !!(progNum && Number(progNum) === nextNum && p.listaJogos?.length === 14);
  // Depois que a Caixa tira a programação do ar (jogos já disputados), mantém os 14 jogos visíveis até a apuração.
  const { count: stored } = await db.from("loteca_games").select("seq", { count: "exact", head: true }).eq("contest", nextNum);
  const keep = !published && (stored ?? 0) >= 14;
  await db.from("contests").upsert({
    number: nextNum,
    draw_date: brToIso(p?.dataProximoConcurso) ?? brToIso(last?.dataProximoConcurso),
    ...(keep ? {} : {
      bet_start: published ? brToIso(p.dataInicioApostas) : null,
      bet_end: published ? brToIso(p.dataFimApostas) : null,
      games_start: published ? brToIso(p.dataInicioRealizacaoJogos) : null,
      games_end: published ? brToIso(p.dataFimRealizacaoJogos) : null,
    }),
    ...(last?.valorEstimadoProximoConcurso != null ? { estimated_prize: last.valorEstimadoProximoConcurso } : {}),
    status: "proximo", official_published: published || keep, updated_at: new Date().toISOString(),
  });
  if (!published) return;
  for (const g of p.listaJogos) {
    const row = { contest: nextNum, seq: g.nuSequencial, home_name: g.nomeEquipeUm, away_name: g.nomeEquipeDois, game_date: brToIso(g.dtJogo) };
    const { data: ex } = await db.from("loteca_games").select("home_name,away_name,game_date").eq("contest", nextNum).eq("seq", g.nuSequencial).maybeSingle();
    if (!ex) await db.from("loteca_games").insert(row);
    else if (ex.home_name !== row.home_name || ex.away_name !== row.away_name || ex.game_date !== row.game_date) {
      // confronto alterado pela Caixa: refaz associação
      await db.from("loteca_games").update({ ...row, match_status: "pendente", source_event_id: null }).eq("contest", nextNum).eq("seq", g.nuSequencial);
    }
  }
  // Backfill only after the next schedule is safely stored, never ahead of it.
  if (last) {
    const { data: hist } = await db.from("contests").select("number").eq("results_official", true).order("number");
    const have = new Set((hist ?? []).map((h) => h.number));
    for (let n = last.numero - 1; n > last.numero - 9; n--) {
      if (!have.has(n)) { try { await saveResultContest(db, await getJson(`${CAIXA}/${n}`)); } catch { /* tenta depois */ } break; }
    }
  }
}

// ---------- Placares (ESPN, endpoint público gratuito) ----------
function parseEvent(e: any) {
  const c = e.competitions?.[0] ?? {};
  const comp = (side: string) => c.competitors?.find((x: any) => x.homeAway === side) ?? {};
  const h = comp("home"), a = comp("away");
  const names = (t: any) => [t?.displayName, t?.shortDisplayName, t?.name, t?.location].filter(Boolean);
  const leagueId = String(e.uid ?? "").match(/l:(\d+)/)?.[1] ?? null;
  const st = e.status ?? c.status ?? {};
  return {
    id: String(e.id), date: e.date as string, leagueId,
    neutralSite: !!c.neutralSite,
    homeNames: names(h.team), awayNames: names(a.team),
    home: h, away: a, venue: c.venue?.fullName ? [c.venue.fullName, c.venue.address?.city].filter(Boolean).join(" – ") : null,
    state: st.type?.state ?? null, statusName: st.type?.name ?? null, clock: st.displayClock ?? null, period: st.period ?? null,
    leagueName: e.season?.slug ?? null,
    details: (c.details ?? []).map((d: any) => ({
      type: d.scoringPlay ? "gol" : d.redCard ? "vermelho" : d.yellowCard ? "amarelo" : "outro",
      minute: d.clock?.displayValue ?? "", side: d.team?.id === h.team?.id ? "home" : "away",
      player: d.athletesInvolved?.[0]?.displayName ?? null, penalty: !!d.penaltyKick, ownGoal: !!d.ownGoal,
    })).filter((d: any) => d.type !== "outro"),
  };
}

async function syncSports(db: DB) {
  const { data: contests } = await db.from("contests").select("number").eq("results_official", false).order("number", { ascending: false }).limit(3);
  if (!contests?.length) return;
  const { data: games } = await db.from("loteca_games").select("*").in("contest", contests.map((c) => c.number));
  if (!games?.length) return;
  // Uma requisição por data (cobre todos os campeonatos) – não por jogo nem por visitante
  const dates = new Set<string>();
  for (const g of games) {
    if (g.state === "post" && g.match_status === "validado") continue;
    if (!g.game_date) continue;
    const d = new Date(g.game_date + "T12:00:00Z");
    dates.add(g.game_date.replaceAll("-", ""));
    d.setUTCDate(d.getUTCDate() + 1); dates.add(d.toISOString().slice(0, 10).replaceAll("-", ""));
  }
  const events: ReturnType<typeof parseEvent>[] = [];
  const boards = await mapConcurrent([...dates], 6, (d) => getJson(`${ESPN}/all/scoreboard?dates=${d}&limit=1000`));
  for (const j of boards) for (const e of j.events ?? []) events.push(parseEvent(e));
  const byId = new Map(events.map((e) => [e.id, e]));
  const cands: Candidate[] = events.map((e) => ({ id: e.id, date: e.date, homeNames: e.homeNames, awayNames: e.awayNames }));
  const now = new Date().toISOString();
  await mapConcurrent(games, 6, async (g) => {
    let ev = g.source_event_id ? byId.get(g.source_event_id) : undefined;
    const upd: Database["public"]["Tables"]["loteca_games"]["Update"] = {};
    if (g.match_status !== "validado") {
      const m = findMatch(g.home_name, g.away_name, g.game_date, cands);
      upd.match_status = m.status;
      upd.match_note = m.status === "ambiguo" ? "Mais de uma partida compatível – aguardando validação manual"
        : m.status === "nao_encontrado" ? "Partida não encontrada na fonte gratuita (campeonato pode não ser coberto)" : null;
      if (m.candidate) { ev = byId.get(m.candidate.id); upd.source = "espn"; upd.source_event_id = m.candidate.id; }
    }
    if (ev) {
      Object.assign(upd, {
        source_league: ev.leagueId, league_name: ev.leagueName,
        home_team_id: ev.home.team?.id ?? null, away_team_id: ev.away.team?.id ?? null,
        home_full: ev.home.team?.displayName ?? null, away_full: ev.away.team?.displayName ?? null,
        home_logo: ev.home.team?.logo ?? null, away_logo: ev.away.team?.logo ?? null,
        venue: ev.venue, kickoff: ev.date, state: ev.state, status_detail: ev.statusName, clock: ev.clock, period: ev.period,
        home_score: ev.state === "pre" ? null : Number(ev.home.score ?? 0),
        away_score: ev.state === "pre" ? null : Number(ev.away.score ?? 0),
        events: [...ev.details, { type: "context", neutralSite: ev.neutralSite }], live_updated_at: now,
      });
    }
    if (Object.keys(upd).length) await db.from("loteca_games").update(upd).eq("contest", g.contest).eq("seq", g.seq);
  });
}

// ---------- Prognósticos ----------
export function parseHistory(j: any, teamId: string, before: number): MatchRec[] {
  const recs: MatchRec[] = [];
  for (const e of j.events ?? []) {
    if (new Date(e.date).getTime() >= before) continue;
    const c = e.competitions?.[0]; if (!c?.status?.type?.completed) continue;
    const me = c.competitors?.find((x: any) => x.team?.id === teamId);
    const op = c.competitors?.find((x: any) => x.team?.id !== teamId);
    if (!me || !op) continue;
    const gf = Number(me.score?.value ?? me.score), ga = Number(op.score?.value ?? op.score);
    if (Number.isNaN(gf) || Number.isNaN(ga)) continue;
    recs.push({ date: e.date, isHome: me.homeAway === "home", gf, ga, oppId: String(op.team.id) });
  }
  return recs.sort((a, b) => b.date.localeCompare(a.date));
}

export function canPredict(kickoff: string | null, state: string | null, now: number): boolean {
  return !!kickoff && state !== "in" && state !== "post" && new Date(kickoff).getTime() > now + 5 * 60e3;
}

async function teamHistory(teamId: string, leagueId: string | null, before: number): Promise<MatchRec[]> {
  // The all endpoint returns empty schedules for some Brazilian clubs.
  const primary = leagueId ? LEAGUE_SLUG[leagueId] : undefined;
  const slugs = [...new Set([primary ?? "all", "all", "bra.1", "bra.2", "arg.1"])];
  for (const slug of slugs) {
    try {
      const j = await getJson(`${ESPN}/${slug}/teams/${teamId}/schedule`);
      const records = parseHistory(j, teamId, before);
      if (records.length >= 3) return records;
    } catch { /* try the next free endpoint */ }
  }
  return [];
}

async function syncPredictions(db: DB) {
  const { data: next } = await db.from("contests").select("number").eq("status", "proximo").order("number", { ascending: false }).limit(1).maybeSingle();
  if (!next) return;
  const [{ data: games }, { data: preds }] = await Promise.all([
    db.from("loteca_games").select("*").eq("contest", next.number).eq("match_status", "validado"),
    db.from("predictions").select("seq,generated_at,model_version").eq("contest", next.number),
  ]);
  const predAt = new Map((preds ?? []).map((p) => [p.seq, p]));
  const now = Date.now();
  const todo = (games ?? []).filter((g) => canPredict(g.kickoff, g.state, now) && g.home_team_id && g.away_team_id
    && (!predAt.has(g.seq) || predAt.get(g.seq)?.model_version !== MODEL_VERSION || now - new Date(predAt.get(g.seq)?.generated_at ?? 0).getTime() > 6 * 3600e3));
  if (!todo.length) return;
  const ranks = new Map<string, Map<string, number>>();
  const slugs = [...new Set(todo.map((g) => LEAGUE_SLUG[g.source_league ?? ""]).filter((s): s is string => !!s))];
  await mapConcurrent(slugs, 6, async (slug) => {
    const rank = new Map<string, number>();
    const table = await standings(slug);
    for (const entry of table.rows) rank.set(entry.id, entry.rank);
    ranks.set(slug, rank);
  });
  const histories = new Map<string, Promise<MatchRec[]>>();
  const history = (id: string, league: string | null) => {
    const key = `${league}-${id}`;
    const cached = histories.get(key);
    if (cached) return cached;
    const pending = teamHistory(id, league, now);
    histories.set(key, pending);
    return pending;
  };
  // Three games, each with two histories, fit the six outbound slots.
  await mapConcurrent(todo, 3, async (g) => {
    if (!g.home_team_id || !g.away_team_id || !g.kickoff) return;
    const [home, away] = await Promise.all([history(g.home_team_id, g.source_league), history(g.away_team_id, g.source_league)]);
    const h2h = home.filter((r) => r.oppId === g.away_team_id).slice(0, 5)
      .map((r) => ({ homeGoals: r.isHome ? r.gf : r.ga, awayGoals: r.isHome ? r.ga : r.gf, date: r.date }));
    const rank = ranks.get(LEAGUE_SLUG[g.source_league ?? ""] ?? "");
    const homeRank = rank?.get(g.home_team_id) ?? null, awayRank = rank?.get(g.away_team_id) ?? null;
    const hn = g.home_full ?? g.home_name, an = g.away_full ?? g.away_name;
    const neutralSite = Array.isArray(g.events) && g.events.some((e) => e !== null && typeof e === "object" && !Array.isArray(e) && e['type'] === "context" && e['neutralSite'] === true);
    const p = predict({ homeName: hn, awayName: an, home, away, h2h, homeRank, awayRank, neutralSite });
    if (!p) {
      await db.from("loteca_games").update({ match_note: "Histórico insuficiente na fonte gratuita para calcular um prognóstico confiável." }).eq("contest", g.contest).eq("seq", g.seq);
      await log(db, "predicao", false, `Jogo ${g.seq}: dados insuficientes`); return;
    }
    const { error } = await db.from("predictions").upsert({
      contest: g.contest, seq: g.seq, p1: p.p1, px: p.px, p2: p.p2, lambda_home: p.lambdaHome, lambda_away: p.lambdaAway,
      pick: p.pick, top_pick: p.topPick, confidence: p.confidence, complete: p.complete,
      factors: JSON.parse(JSON.stringify(p.factors)), explanation: p.explanation, model_version: MODEL_VERSION,
      kickoff: g.kickoff, generated_at: new Date().toISOString(),
    });
    if (error) await log(db, "predicao", false, `Jogo ${g.seq}: ${error.message}`);
    else if (g.match_note) await db.from("loteca_games").update({ match_note: null }).eq("contest", g.contest).eq("seq", g.seq);
  });
}
