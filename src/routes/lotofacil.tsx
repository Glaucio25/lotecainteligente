import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { queryOptions, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Copy, Dices, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getLotofacil, refreshLotofacil } from "@/lib/lotofacil/lotofacil.functions";
import { delays, frequency, generateBets, leastFrequent, mostFrequent, pad, parity, repeating, sumRanges, type Draw } from "@/lib/lotofacil/stats";

const lfQuery = queryOptions({ queryKey: ["lotofacil"], queryFn: () => getLotofacil(), staleTime: 300_000 });
export const Route = createFileRoute("/lotofacil")({
  head: () => ({ meta: [
    { title: "Lotofácil: resultados, estatísticas e gerador – Loteca Inteligente" },
    { name: "description", content: "Todos os concursos da Lotofácil, dezenas que mais e menos saem, atrasadas e gerador de apostas aleatórias." },
    { property: "og:title", content: "Lotofácil – Loteca Inteligente" },
    { property: "og:description", content: "Resultados oficiais e estatísticas de todo o histórico da Lotofácil." },
  ] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(lfQuery),
  component: Lotofacil,
});

const brDate = (d: string | null) => d ? d.split("-").reverse().join("/") : "—";
const money = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

function Ball({ n, size = "md", muted }: { n: number; size?: "sm" | "md" | "lg"; muted?: boolean }) {
  const s = size === "lg" ? "h-11 w-11 text-base" : size === "sm" ? "h-7 w-7 text-xs" : "h-9 w-9 text-sm";
  return <span className={`inline-flex shrink-0 items-center justify-center rounded-full font-mono font-bold ${s} ${muted ? "bg-secondary text-muted-foreground" : "bg-violet-500 text-white"}`}>{pad(n)}</span>;
}

function Lotofacil() {
  const { data } = useSuspenseQuery(lfQuery);
  const qc = useQueryClient();
  useEffect(() => { refreshLotofacil().then((r) => { if (r.updated) void qc.invalidateQueries({ queryKey: ["lotofacil"] }); }).catch(() => {}); }, [qc]);
  const last = data.draws[0];
  return <div className="mx-auto max-w-6xl px-4 py-8">
    <p className="font-mono text-xs uppercase text-primary">Resultados oficiais da Caixa</p>
    <h1 className="font-display text-5xl font-bold uppercase">Lotofácil</h1>
    {data.error && <p role="alert" className="mt-4 text-sm text-away">{data.error}</p>}
    {!last && !data.error && <p className="mt-6 text-muted-foreground">Carregando o histórico de concursos pela primeira vez… recarregue em alguns instantes.</p>}
    {last && <section className="mt-6 rounded-lg border border-violet-500/40 bg-violet-500/10 p-5">
      <p className="text-sm text-muted-foreground">Último concurso</p>
      <p className="font-display text-3xl font-bold">#{last.number} <span className="text-lg font-normal text-muted-foreground">· {brDate(last.draw_date)}</span></p>
      <div className="mt-3 flex flex-wrap gap-2">{last.numbers.map((n) => <Ball key={n} n={n} size="lg" />)}</div>
    </section>}
    <Tabs defaultValue="concursos" className="mt-8">
      <TabsList className="grid h-auto w-full grid-cols-3">
        <TabsTrigger value="concursos">Todos os concursos</TabsTrigger>
        <TabsTrigger value="gerar">Gerar apostas</TabsTrigger>
        <TabsTrigger value="stats">Estatísticas</TabsTrigger>
      </TabsList>
      <TabsContent value="concursos"><Contests draws={data.draws} /></TabsContent>
      <TabsContent value="gerar"><Generator /></TabsContent>
      <TabsContent value="stats"><Stats draws={data.draws} /></TabsContent>
    </Tabs>
  </div>;
}

const PER = 20;
function Contests({ draws }: { draws: Draw[] }) {
  const [q, setQ] = useState(""); const [page, setPage] = useState(0); const [open, setOpen] = useState<number | null>(null);
  const list = useMemo(() => q.trim() ? draws.filter((d) => String(d.number).includes(q.trim())) : draws, [draws, q]);
  const pages = Math.max(1, Math.ceil(list.length / PER)); const p = Math.min(page, pages - 1);
  return <div className="mt-4">
    <div className="relative max-w-xs"><Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
      <Input aria-label="Buscar concurso" placeholder="Buscar nº do concurso" inputMode="numeric" className="pl-9" value={q} onChange={(e) => { setQ(e.target.value.replace(/\D/g, "")); setPage(0); }} /></div>
    <p className="mt-2 text-xs text-muted-foreground">{list.length} concurso(s)</p>
    <ul className="mt-3 divide-y divide-border rounded-lg border border-border">
      {list.slice(p * PER, p * PER + PER).map((d) => <li key={d.number} className="p-3">
        <div className="grid gap-2 sm:grid-cols-[7rem_6rem_minmax(0,1fr)_auto] sm:items-center">
          <span className="font-mono font-bold">#{d.number}</span><span className="text-sm text-muted-foreground">{brDate(d.draw_date)}</span>
          <div className="flex flex-wrap gap-1">{d.numbers.map((n) => <Ball key={n} n={n} size="sm" />)}</div>
          {d.prizes.length > 0 && <Button variant="ghost" size="sm" onClick={() => setOpen(open === d.number ? null : d.number)}>{open === d.number ? "Ocultar prêmios" : "Prêmios"}</Button>}
        </div>
        {open === d.number && <table className="mt-3 w-full text-sm"><tbody>{d.prizes.map((pr) => <tr key={pr.faixa} className="border-t border-border"><td className="py-1">{pr.faixa}</td><td className="py-1 text-right">{pr.ganhadores.toLocaleString("pt-BR")} ganhador(es)</td><td className="py-1 text-right font-mono">{money(pr.valor)}</td></tr>)}</tbody></table>}
      </li>)}
    </ul>
    <div className="mt-3 flex items-center justify-between gap-2">
      <Button variant="secondary" size="sm" disabled={p === 0} onClick={() => setPage(p - 1)}>Anterior</Button>
      <span className="text-sm text-muted-foreground">Página {p + 1} de {pages}</span>
      <Button variant="secondary" size="sm" disabled={p >= pages - 1} onClick={() => setPage(p + 1)}>Próxima</Button>
    </div>
  </div>;
}

function Generator() {
  const [qty, setQty] = useState("5"); const [bets, setBets] = useState<number[][]>([]);
  const copy = async () => { await navigator.clipboard.writeText(bets.map((b, i) => `Aposta ${i + 1}: ${b.map(pad).join(" ")}`).join("\n")); toast.success("Apostas copiadas"); };
  return <div className="mt-4">
    <p className="text-sm text-muted-foreground">Cada aposta tem 15 dezenas diferentes entre 01 e 25, sorteadas ao acaso. Nenhum método aumenta a chance de ganhar.</p>
    <form className="mt-4 flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); setBets(generateBets(Number(qty))); }}>
      <label className="text-sm">Quantidade de apostas (1 a 100)
        <Input type="number" min={1} max={100} value={qty} onChange={(e) => setQty(e.target.value)} className="mt-1 w-32" /></label>
      <Button type="submit"><Dices />Gerar Apostas</Button>
      {bets.length > 0 && <Button type="button" variant="secondary" onClick={() => { void copy(); }}><Copy />Copiar todas</Button>}
    </form>
    <ol className="mt-5 grid gap-3 md:grid-cols-2">{bets.map((b, i) => <li key={i} className="rounded-lg border border-border p-3">
      <p className="mb-2 text-xs text-muted-foreground">Aposta {i + 1}</p><div className="flex flex-wrap gap-1.5">{b.map((n) => <Ball key={n} n={n} size="sm" />)}</div></li>)}</ol>
  </div>;
}

const PERIODS = [["50", "Últimos 50"], ["100", "Últimos 100"], ["200", "Últimos 200"], ["all", "Todo o histórico"]] as const;
function Stats({ draws: all }: { draws: Draw[] }) {
  const [period, setPeriod] = useState<string>("all");
  const draws = period === "all" ? all : all.slice(0, Number(period));
  const s = useMemo(() => ({ most: mostFrequent(draws), least: leastFrequent(draws), rep: repeating(draws), late: delays(draws), freq: frequency(draws), par: parity(draws), sum: sumRanges(draws) }), [draws]);
  const max = Math.max(1, ...s.freq.map((f) => f.count));
  const Card = ({ title, children }: { title: string; children: React.ReactNode }) => <section className="rounded-lg border border-border p-4"><h2 className="font-display text-xl font-bold uppercase">{title}</h2><div className="mt-3">{children}</div></section>;
  const Row = ({ n, label }: { n: number; label: string }) => <li className="flex items-center gap-2"><Ball n={n} size="sm" /><span className="text-sm text-muted-foreground">{label}</span></li>;
  return <div className="mt-4">
    <div className="flex flex-wrap gap-2" role="group" aria-label="Período">{PERIODS.map(([v, l]) => <Button key={v} size="sm" variant={period === v ? "default" : "secondary"} aria-pressed={period === v} onClick={() => setPeriod(v)}>{l}</Button>)}</div>
    <p className="mt-2 text-xs text-muted-foreground">Baseado em {draws.length} concurso(s). Estatística de resultados passados não prevê sorteios futuros.</p>
    <div className="mt-4 grid gap-4 md:grid-cols-2">
      <Card title="Mais saíram"><ul className="grid grid-cols-2 gap-2">{s.most.slice(0, 10).map((x) => <Row key={x.n} n={x.n} label={`${x.count} vezes`} />)}</ul></Card>
      <Card title="Menos saíram"><ul className="grid grid-cols-2 gap-2">{s.least.slice(0, 10).map((x) => <Row key={x.n} n={x.n} label={`${x.count} vezes`} />)}</ul></Card>
      <Card title="Mais repetindo"><ul className="grid grid-cols-2 gap-2">{s.rep.slice(0, 10).map((x) => <Row key={x.n} n={x.n} label={`${x.streak} concurso(s) seguidos`} />)}</ul></Card>
      <Card title="Mais tempo sem sair"><ul className="grid grid-cols-2 gap-2">{s.late.slice(0, 10).map((x) => <Row key={x.n} n={x.n} label={x.delay === 0 ? "saiu no último" : `há ${x.delay} concurso(s)`} />)}</ul></Card>
      <Card title="Par / ímpar"><ul className="space-y-1 text-sm">{s.par.slice(0, 6).map((x) => <li key={x.evens} className="flex justify-between"><span>{x.evens} pares · {x.odds} ímpares</span><span className="font-mono">{x.pct.toFixed(1)}%</span></li>)}</ul></Card>
      <Card title="Soma das dezenas"><ul className="space-y-1 text-sm">{s.sum.slice(0, 6).map((x, i) => <li key={x.from} className={`flex justify-between ${i === 0 ? "font-semibold text-primary" : ""}`}><span>{x.from} a {x.to}</span><span className="font-mono">{x.pct.toFixed(1)}%</span></li>)}</ul></Card>
    </div>
    <section className="mt-4 rounded-lg border border-border p-4"><h2 className="font-display text-xl font-bold uppercase">Frequência geral</h2>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{s.freq.map((f) => <li key={f.n} className="grid grid-cols-[auto_minmax(0,1fr)_3.5rem] items-center gap-2">
        <Ball n={f.n} size="sm" /><span className="h-2 rounded bg-secondary"><span className="block h-2 rounded bg-violet-500" style={{ width: `${(f.count / max) * 100}%` }} /></span><span className="text-right font-mono text-sm">{f.count}</span></li>)}</ul>
    </section>
  </div>;
}
