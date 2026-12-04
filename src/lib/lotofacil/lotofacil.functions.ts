import { createServerFn } from "@tanstack/react-start";

export const getLotofacil = createServerFn({ method: "GET" }).handler(async () => {
  const { publicDb } = await import("@/lib/loteca/public-db.server");
  const { loadDraws } = await import("./lotofacil.server");
  try { return { draws: await loadDraws(publicDb()), error: null as string | null }; }
  catch (e) { console.error("Lotofácil", e); return { draws: [], error: "Resultados temporariamente indisponíveis." }; }
});
export const refreshLotofacil = createServerFn({ method: "POST" }).handler(async () => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { syncLotofacil } = await import("./lotofacil.server");
  try { return { updated: await syncLotofacil(supabaseAdmin) }; }
  catch (e) { console.error("Atualização Lotofácil", e); return { updated: false }; }
});
