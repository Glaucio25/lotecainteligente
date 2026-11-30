import { useQuery } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { getMatchStats } from "@/lib/loteca/match-stats.functions";
import { fmtTime } from "@/lib/loteca/format";

export function MatchStatsDialog({ eventId, live, title, open, onOpenChange }: { eventId: string; live: boolean; title: string; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { data, isPending, isFetching } = useQuery({
    queryKey: ["match-stats", eventId], queryFn: () => getMatchStats({ data: { eventId } }),
    enabled: open, staleTime: live ? 15_000 : 300_000, refetchInterval: open && live ? 30_000 : false,
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl uppercase">{title}</DialogTitle>
          <DialogDescription>{data?.detail || (live ? "Ao vivo" : "Encerrado")}{data?.updatedAt ? ` · atualizado ${fmtTime(data.updatedAt)}` : ""}{isFetching && !isPending ? " · atualizando…" : ""}</DialogDescription>
        </DialogHeader>
        {isPending ? <p className="py-8 text-center text-sm text-muted-foreground">Carregando estatísticas…</p> : data && (
          <div className="space-y-5">
            {data.error && <p role="alert" className="text-sm text-away">{data.error}</p>}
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
