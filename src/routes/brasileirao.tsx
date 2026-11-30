import { createFileRoute } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getBrasileirao } from "@/lib/loteca/standings.functions";
import { fmtTime } from "@/lib/loteca/format";

const tableQuery = queryOptions({ queryKey: ["brasileirao"], queryFn: () => getBrasileirao(), staleTime: 30000, refetchInterval: (q) => (q.state.data?.liveCount ? 30000 : 300000) });
export const Route = createFileRoute("/brasileirao")({
  head: () => ({ meta: [
    { title: "Tabela do Brasileirão Série A – Loteca Inteligente" },
    { name: "description", content: "Classificação do Brasileirão Série A, pontos, vitórias, empates e saldo de gols atualizados." },
    { property: "og:title", content: "Tabela do Brasileirão – Loteca Inteligente" },
    { property: "og:description", content: "Confira a classificação real dos 20 clubes do Brasileirão Série A." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" },
  ] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(tableQuery),
  component: Brasileirao,
});

function Brasileirao() {
  const { data, refetch, isFetching } = useSuspenseQuery(tableQuery);
  return <div className="mx-auto max-w-6xl px-4 py-8">
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div><p className="font-mono text-xs uppercase text-primary">Série A · {data.season}</p><h1 className="font-display text-5xl font-bold uppercase">Brasileirão</h1></div>
      <Button variant="secondary" onClick={() => { void refetch(); }} disabled={isFetching}><RefreshCw className={isFetching ? "animate-spin motion-reduce:animate-none" : ""} />Atualizar</Button>
    </div>
    <p className="mt-3 text-xs text-muted-foreground">Fonte: ESPN · Atualização: {fmtTime(data.updatedAt)}</p>
    {data.liveCount > 0 && <p className="mt-3 flex items-center gap-2 text-sm font-semibold text-live"><span className="h-2 w-2 animate-pulse rounded-full bg-live motion-reduce:animate-none" />Tabela ao vivo: {data.liveCount} jogo(s) em andamento contando como se terminassem agora (vitória 3, empate 1). Atualiza a cada 30 s.</p>}
    {data.error && <p role="alert" className="mt-4 text-sm text-away">{data.error}</p>}
    <div className="mt-6 overflow-x-auto">
      <table className="w-full text-sm tabular-nums">
        <caption className="sr-only">Classificação do Brasileirão Série A {data.season}</caption>
        <thead className="border-b border-border text-xs text-muted-foreground"><tr>
          <th scope="col" className="p-3 text-left">Pos.</th><th scope="col" className="p-3 text-left">Clube</th>
          {["PTS", "J", "V", "E", "D", "GP", "GC", "SG"].map((label) => <th scope="col" key={label} className="p-3 text-right">{label}</th>)}
        </tr></thead>
        <tbody>{data.rows.map((team) => <tr key={team.id} className={`border-b border-border hover:bg-secondary ${team.live ? "bg-live/5" : ""}`}>
          <td className={`p-3 font-mono font-bold ${team.rank <= 4 ? "text-primary" : team.rank >= 17 ? "text-away" : "text-muted-foreground"}`}>{team.rank}</td>
          <th scope="row" className="px-3 py-2 text-left font-medium"><div className="flex items-center gap-3 whitespace-nowrap">{team.logo && <img src={team.logo} alt="" className="h-7 w-7 object-contain" />}<span>{team.name}</span>{team.live && <span className="rounded bg-live/15 px-1.5 py-0.5 font-mono text-xs text-live">AO VIVO {team.live.score} x {team.live.opponent}{team.live.delta ? ` ${team.live.delta > 0 ? "▲" : "▼"}${Math.abs(team.live.delta)}` : ""}</span>}</div></th>
          {[team.points, team.played, team.wins, team.draws, team.losses, team.goalsFor, team.goalsAgainst, team.goalDifference].map((value, i) => <td key={i} className={`p-3 text-right ${i === 0 ? "font-bold text-foreground" : "text-muted-foreground"}`}>{value}</td>)}
        </tr>)}</tbody>
      </table>
    </div>
  </div>;
}