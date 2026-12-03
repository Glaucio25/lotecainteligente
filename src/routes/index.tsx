import { createFileRoute } from "@tanstack/react-router";
import { queryOptions, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { getContestDashboard, getDashboard, refreshDashboard } from "@/lib/loteca/api.functions";
import { LIVE_POLL_MS } from "@/lib/loteca/update-policy";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { GameCard } from "@/components/loteca/GameCard";
import { GoalAlerts } from "@/components/loteca/GoalAlerts";
import { fmtDate, fmtMoney, fmtTime } from "@/lib/loteca/format";
import { Button } from "@/components/ui/button";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { RefreshCw } from "lucide-react";

export const dashboardQuery = queryOptions({
  queryKey: ["dashboard"],
  queryFn: () => getDashboard(),
  staleTime: LIVE_POLL_MS,
  // O ciclo abaixo já atualiza e grava estes dados; evitar uma segunda consulta simultânea.
  refetchInterval: false,
  refetchOnWindowFocus: false,
});

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Loteca Inteligente – próximo concurso, jogos ao vivo e prognósticos" },
      { name: "description", content: "Os 14 jogos do próximo concurso da Loteca com placares ao vivo e prognósticos estatísticos gratuitos." },
      { property: "og:title", content: "Loteca Inteligente – ao vivo + prognósticos" },
      { property: "og:description", content: "Acompanhe os 14 jogos da Loteca ao vivo e veja as probabilidades de cada confronto." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(dashboardQuery),
  component: Index,
});

function Index() {
  const { data: latestData } = useSuspenseQuery(dashboardQuery);
  const [selected, setSelected] = useState<number | null>(null);
  const previous = useQuery({
    queryKey: ["contest-dashboard", selected],
    queryFn: () => getContestDashboard({ data: { contest: selected ?? 1 } }),
    enabled: selected != null,
    staleTime: LIVE_POLL_MS,
    refetchInterval: (query) => query.state.data?.games.some((g) => g.state === "in") ? LIVE_POLL_MS : 60_000,
    refetchOnWindowFocus: false,
  });
  const data = selected == null ? latestData : previous.data;
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const refreshFn = useServerFn(refreshDashboard);
  const live = data?.games.filter((g) => g.state === "in").length ?? 0;
  const anyLive = live > 0 || latestData.games.some((g) => g.state === "in");
  const pollMs = anyLive ? LIVE_POLL_MS : latestData.games.some((g) => !g.prediction && g.state === "pre") ? 15_000 : 60_000;
  useEffect(() => {
    let active = true;
    let running = false;
    const update = async () => {
      if (running) return;
      running = true;
      try {
        const result = await refreshFn();
        if (active) qc.setQueryData(["dashboard"], result);
      } catch { /* cached data remains available */ }
      finally { running = false; }
    };
    void update();
    const timer = setInterval(() => { if (document.visibilityState === "visible") void update(); }, pollMs);
    const onFocus = () => { void update(); };
    window.addEventListener("focus", onFocus);
    return () => { active = false; clearInterval(timer); window.removeEventListener("focus", onFocus); };
  }, [qc, refreshFn, pollMs]);
  const c = data?.contest;
  const refresh = async () => {
    setBusy(true);
    try { qc.setQueryData(["dashboard"], await refreshFn()); if (selected != null) await previous.refetch(); }
    catch { toast.error("Não foi possível atualizar agora. Tente novamente em instantes."); }
    finally { setBusy(false); }
  };
  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Select value={selected == null ? "latest" : String(selected)} onValueChange={(v) => setSelected(v === "latest" ? null : Number(v))}>
          <SelectTrigger aria-label="Selecionar concurso" className="w-full sm:w-72"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="latest">Próxima Loteca</SelectItem>{latestData.contests.filter((contest) => contest.number !== latestData.contest?.number).map((contest) => <SelectItem key={contest.number} value={String(contest.number)}>Loteca #{contest.number}{contest.results_official ? " · resultado oficial" : " · aguardando apuração"}</SelectItem>)}</SelectContent>
        </Select>
        {selected != null && <Button variant="outline" onClick={() => setSelected(null)}>Voltar à próxima Loteca</Button>}
      </div>
      {previous.isError && selected != null && <p role="alert" className="mb-4 text-sm text-away">Não foi possível consultar este concurso. Tente atualizar.</p>}
      {!data ? <p className="py-8 text-muted-foreground">Carregando concurso…</p> : <>
      <section className="mb-8 grid gap-6 md:grid-cols-[2fr_1fr]">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-primary">{selected == null ? "Próximo concurso" : c?.results_official ? "Concurso anterior · resultado oficial" : "Concurso anterior · aguardando apuração"}</p>
          <h1 className="font-display text-6xl font-bold uppercase leading-none md:text-7xl">
            Loteca {c ? <span className="text-primary">#{c.number}</span> : "—"}
          </h1>
          {c && (
            <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-4">
              <div><dt className="text-muted-foreground">Prêmio estimado</dt><dd className="font-semibold">{fmtMoney(c.estimated_prize)}</dd></div>
              <div><dt className="text-muted-foreground">Apostas até</dt><dd className="font-semibold">{fmtDate(c.bet_end)}</dd></div>
              <div><dt className="text-muted-foreground">Jogos</dt><dd className="font-semibold">{fmtDate(c.games_start)} – {fmtDate(c.games_end)}</dd></div>
              <div><dt className="text-muted-foreground">Apuração</dt><dd className="font-semibold">{fmtDate(c.draw_date)}</dd></div>
            </dl>
          )}
        </div>
        <aside className="rounded-lg border border-border bg-card p-4 text-sm">
          <div className="flex items-center justify-between">
            <span className="font-semibold">{live ? <span className="text-live">● {live} jogo(s) ao vivo</span> : "Nenhum jogo ao vivo"}</span>
            <Button size="sm" variant="secondary" onClick={refresh} disabled={busy}><RefreshCw className={busy ? "animate-spin motion-reduce:animate-none" : ""} />{busy ? "Atualizando…" : "Atualizar"}</Button>
          </div>
          <p className="mt-3 text-muted-foreground">Última atualização: {fmtTime(data.sync.lastOk)}</p>
          <p className="mt-2 font-mono text-xs text-primary">{data.games.filter((g) => !!g.prediction).length} de {data.games.length || 14} prognósticos disponíveis</p>
          {data.sync.lastError && <p className="mt-2 text-xs text-away">Aviso: {data.sync.lastError}</p>}
          <p className="mt-3 text-xs text-muted-foreground">Fonte: Caixa e ESPN · Consulta ao vivo a cada {LIVE_POLL_MS / 1000} s, sujeita ao atraso da fonte; não é instantânea.</p>
        </aside>
      </section>

      <GoalAlerts games={data.games} contest={c?.number ?? null} />

      {!c?.official_published || data.games.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border p-10 text-center">
          <h2 className="font-display text-3xl uppercase">Programação não confirmada nesta consulta</h2>
          <p className="mt-2 text-muted-foreground">Ainda não recebemos os 14 jogos do concurso {c?.number ?? ""}. Isso pode ser uma falha de acesso à fonte, não significa que a Caixa ainda não publicou. Mantemos os concursos anteriores disponíveis e tentamos novamente automaticamente.</p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {data.games.map((g) => <GameCard key={g.seq} g={g} />)}
        </div>
      )}
      <p className="mt-8 text-center text-xs text-muted-foreground">Prognósticos são estimativas estatísticas, sem garantia de acerto. Jogue com responsabilidade. Proibido para menores de 18 anos.</p>
      </>}
    </div>
  );
}
