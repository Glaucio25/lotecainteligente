import { createServerFn } from "@tanstack/react-start";
import type { Database } from "@/integrations/supabase/types";

export type Game = Database["public"]["Tables"]["loteca_games"]["Row"];
export type Prediction = Database["public"]["Tables"]["predictions"]["Row"];
export type Contest = Database["public"]["Tables"]["contests"]["Row"];
export type GameWithPred = Game & { prediction: Prediction | null };

async function loadDashboard() {
  const { publicDb } = await import("./public-db.server");
  const db = publicDb();
  const [{ data: contest }, { data: lastResult }] = await Promise.all([
    db.from("contests").select("*").eq("status", "proximo").order("number", { ascending: false }).limit(1).maybeSingle(),
    db.from("contests").select("*").eq("results_official", true).order("number", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const [{ data: games }, { data: preds }, { data: sync }] = await Promise.all([
    contest ? db.from("loteca_games").select("*").eq("contest", contest.number).order("seq") : Promise.resolve({ data: [] as Game[] }),
    contest ? db.from("predictions").select("*").eq("contest", contest.number) : Promise.resolve({ data: [] as Prediction[] }),
    db.from("sync_state").select("*").eq("key", "main").maybeSingle(),
  ]);
  const pm = new Map((preds ?? []).map((p) => [p.seq, p]));
  return {
    contest: contest ?? null,
    lastResult: lastResult ?? null,
    games: (games ?? []).map((g) => ({ ...g, prediction: pm.get(g.seq) ?? null })) as GameWithPred[],
    sync: { lastRun: sync?.last_run ?? null, lastOk: sync?.last_ok ?? null, lastError: sync?.last_error ? "Uma das fontes está temporariamente indisponível. Mantivemos os últimos dados recebidos." : null },
    serverTime: new Date().toISOString(),
  };
}
export type Dashboard = Awaited<ReturnType<typeof loadDashboard>>;

export const getDashboard = createServerFn({ method: "GET" }).handler(() => loadDashboard());
export const refreshDashboard = createServerFn({ method: "POST" }).handler(async () => {
  // Fixed, rate-limited ingestion of public sources only; no caller-selected writes.
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { maybeSync } = await import("./sync.server");
  try { await maybeSync(supabaseAdmin); } catch (error) { console.error("Atualização Loteca", error); }
  return loadDashboard();
});

export const getHistory = createServerFn({ method: "GET" }).handler(async () => {
  const { publicDb } = await import("./public-db.server");
  const db = publicDb();
  const { data: contests } = await db.from("contests").select("*").eq("results_official", true).order("number", { ascending: false }).limit(30);
  const nums = (contests ?? []).map((c) => c.number);
  const [{ data: games }, { data: preds }] = await Promise.all([
    db.from("loteca_games").select("contest,seq,home_name,away_name,game_date,official_home_goals,official_away_goals,official_result,home_logo,away_logo").in("contest", nums.length ? nums : [-1]),
    db.from("predictions").select("contest,seq,p1,px,p2,pick,top_pick,confidence,generated_at,kickoff").in("contest", nums.length ? nums : [-1]),
  ]);
  return { contests: contests ?? [], games: games ?? [], predictions: preds ?? [] };
});

