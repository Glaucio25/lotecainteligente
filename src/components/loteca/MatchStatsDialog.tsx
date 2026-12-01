import { useQuery } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { getMatchStats } from "@/lib/loteca/match-stats.functions";
import { fmtTime } from "@/lib/loteca/format";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ChartNoAxesCombined } from "lucide-react";
import { interpretMatch } from "@/lib/loteca/interpret-match";
import type { Prediction } from "@/lib/loteca/api.functions";

export function MatchStatsDialog({ eventId, live, title, prediction, open, onOpenChange }: { eventId: string; live: boolean; title: string; prediction: Prediction | null; open: boolean; onOpenChange: (o: boolean) => void }) {
  const [showAnalysis, setShowAnalysis] = useState(false);
  const { data, isPending, isFetching, isError, refetch } = useQuery({
    queryKey: ["match-stats", eventId], queryFn: () => getMatchStats({ data: { eventId } }),
    enabled: open, staleTime: live ? 10_000 : 300_000, refetchInterval: (query) => open && (live || query.state.data?.state === "in") ? 10_000 : false,
  });
  const factors = data ? interpretMatch(data) : [];
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl uppercase">{title}</DialogTitle>
          <DialogDescription>{data?.detail || (live ? "Ao vivo" : "Encerrado")}{data?.updatedAt ? ` · atualizado ${fmtTime(data.updatedAt)}` : ""}{isFetching && !isPending ? " · atualizando…" : ""}</DialogDescription>
        </DialogHeader>
        {isError && <div role="alert" className="space-y-2 text-sm text-away"><p>Não foi possível consultar a partida.</p><Button variant="outline" onClick={() => { void refetch(); }}>Tentar novamente</Button></div>}
        {isPending ? <p className="py-8 text-center text-sm text-muted-foreground">Carregando estatísticas…</p> : data && (
          <div className="space-y-5">
            {data.error && <p role="alert" className="text-sm text-away">{data.error}</p>}
            <div className="border-b border-border pb-4">
              <Button variant={showAnalysis ? "secondary" : "outline"} disabled={!!data.error && !prediction} onClick={() => setShowAnalysis((v) => !v)}><ChartNoAxesCombined />{showAnalysis ? "Ocultar análise" : "Analisar partida"}</Button>
              {showAnalysis && <section className="mt-4 space-y-4" aria-label="Análise da partida">
                <div><h3 className="font-display text-xl uppercase">Fatores relevantes</h3><p className="text-xs text-muted-foreground">Leitura gratuita por regras estatísticas · não usa IA generativa.</p></div>
                {factors.map((factor) => <div key={factor.title} className="border-l-2 border-primary pl-3"><h4 className="text-sm font-semibold">{factor.title}</h4><p className="mt-1 font-mono text-xs text-primary">{factor.evidence}</p><p className="mt-1 text-sm text-muted-foreground">{factor.reading}</p></div>)}
                {!factors.length && <p className="text-sm text-muted-foreground">Ainda não há estatísticas ou lances suficientes para interpretar esta partida.</p>}
                {prediction && <div className="border-t border-border pt-3"><h4 className="text-sm font-semibold">Prognóstico registrado antes do jogo: {prediction.pick}</h4><p className="mt-1 font-mono text-xs text-primary">1: {prediction.p1}% · X: {prediction.px}% · 2: {prediction.p2}%</p><p className="mt-2 text-sm text-muted-foreground">{prediction.explanation}</p><p className="mt-2 text-xs text-muted-foreground">Gerado em {fmtTime(prediction.generated_at)}. Permanece preservado após o início da partida.</p></div>}
                <p className="text-xs text-muted-foreground">Sem garantia de acerto. Dados ausentes não são estimados. A análise não verifica desfalques nem qualidade das chances.</p>
              </section>}
            </div>
            <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 text-center">
              <span className="font-semibold">{data.homeName}</span>
              <span className={`rounded bg-secondary px-3 py-1 font-mono text-2xl font-bold ${live ? "text-live" : ""}`}>{data.homeScore} : {data.awayScore}</span>
              <span className="font-semibold">{data.awayName}</span>
            </div>
            {data.stats.length > 0 ? (
              <ul className="space-y-2.5">
                {data.stats.map((s) => {
                  const h = Number(s.home) || 0, a = Number(s.away) || 0, t = h + a || 1;
                  return <li key={s.label} className="text-sm">
                    <div className="flex justify-between font-mono tabular-nums"><span>{s.home}</span><span className="font-sans text-xs text-muted-foreground">{s.label}</span><span>{s.away}</span></div>
                    <div className="mt-1 flex h-1.5 overflow-hidden rounded-full bg-muted"><div className="bg-home" style={{ width: `${(h / t) * 100}%` }} /><div className="bg-away" style={{ width: `${(a / t) * 100}%` }} /></div>
                  </li>;
                })}
              </ul>
            ) : <p className="text-sm text-muted-foreground">A fonte ainda não publicou estatísticas detalhadas desta partida.</p>}
            {data.events.length > 0 && (
              <div>
                <h3 className="mb-2 font-display text-lg uppercase">Lances</h3>
                <ul className="space-y-1.5 text-xs">
                  {data.events.map((e, i) => <li key={i} className="grid grid-cols-[3rem_1.5rem_minmax(0,1fr)] gap-1">
                    <span className="font-mono text-muted-foreground">{e.minute}</span>
                    <span>{e.type === "gol" ? "⚽" : e.type === "amarelo" ? "🟨" : e.type === "vermelho" ? "🟥" : e.type === "substituição" ? "🔁" : "⏱"}</span>
                    <span className="text-muted-foreground">{e.text}</span>
                  </li>)}
                </ul>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
