import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import type { Draw, Prize } from "./stats";

type DB = SupabaseClient<Database>;
const CAIXA = "https://servicebus2.caixa.gov.br/portaldeloterias/api/lotofacil";
// Espelho público e gratuito dos resultados oficiais, usado só para preencher o histórico.
const MIRROR = "https://loteriascaixa-api.herokuapp.com/api/lotofacil";
const UA = { "User-Agent": "Mozilla/5.0 (LotecaInteligente)", Accept: "application/json", Referer: "https://loterias.caixa.gov.br/" };

async function getJson(url: string, ms = 20000): Promise<any> {
  const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), ms);
  try { const r = await fetch(url, { headers: UA, signal: ctrl.signal }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return await r.json(); }
  finally { clearTimeout(t); }
}
const iso = (s?: string | null) => { const m = s?.match(/(\d{2})\/(\d{2})\/(\d{4})/); return m ? `${m[3]}-${m[2]}-${m[1]}` : null; };
type Row = { number: number; draw_date: string | null; numbers: number[]; prizes: Prize[] };

function fromCaixa(j: any): Row | null {
  const nums = (j?.listaDezenas ?? []).map(Number);
  if (!j?.numero || nums.length !== 15) return null;
  return { number: j.numero, draw_date: iso(j.dataApuracao), numbers: nums.sort((a: number, b: number) => a - b),
    prizes: (j.listaRateioPremio ?? []).map((p: any) => ({ faixa: String(p.descricaoFaixa ?? "").trim(), ganhadores: Number(p.numeroDeGanhadores) || 0, valor: Number(p.valorPremio) || 0 })) };
}
function fromMirror(j: any): Row | null {
  const nums = (j?.dezenas ?? []).map(Number);
  if (!j?.concurso || nums.length !== 15) return null;
  return { number: j.concurso, draw_date: iso(j.data), numbers: nums.sort((a: number, b: number) => a - b),
    prizes: (j.premiacoes ?? []).map((p: any) => ({ faixa: String(p.descricao ?? ""), ganhadores: Number(p.ganhadores) || 0, valor: Number(p.valorPremio) || 0 })) };
}

/** Busca novos resultados (no máximo a cada 10 min, compartilhado entre visitantes). */
export async function syncLotofacil(db: DB) {
  const { data: claimed } = await db.rpc("try_claim_sync", { _key: "lotofacil", _min_seconds: 600 });
  if (!claimed) return false;
  const { data: top } = await db.from("lotofacil_draws").select("number").order("number", { ascending: false }).limit(1).maybeSingle();
  const have = top?.number ?? 0;
  let latest: Row | null = null;
  try { latest = fromCaixa(await getJson(CAIXA)); } catch { /* Caixa indisponível: usa o espelho */ }
  let rows: Row[] = [];
  if (latest && latest.number - have <= 5) {
    rows.push(latest);
    for (let n = have + 1; n < latest.number; n++) { try { const r = fromCaixa(await getJson(`${CAIXA}/${n}`)); if (r) rows.push(r); } catch { /* tenta no próximo ciclo */ } }
  } else if (!latest || latest.number > have) {
    const all = await getJson(MIRROR, 45000);
    rows = (Array.isArray(all) ? all : []).map(fromMirror).filter((r): r is Row => !!r && r.number > have);
    if (latest) rows = rows.filter((r) => r.number !== latest!.number).concat(latest);
  }
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await db.from("lotofacil_draws").upsert(rows.slice(i, i + 500).map((r) => ({ ...r, updated_at: new Date().toISOString() })));
    if (error) throw error;
  }
  return rows.length > 0;
}

export async function loadDraws(db: DB): Promise<Draw[]> {
  const out: Draw[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from("lotofacil_draws").select("number,draw_date,numbers,prizes").order("number", { ascending: false }).range(from, from + 999);
    if (error) throw error;
    out.push(...(data ?? []).map((d) => ({ ...d, prizes: (d.prizes ?? []) as unknown as Prize[] })));
    if (!data || data.length < 1000) break;
  }
  return out;
}
