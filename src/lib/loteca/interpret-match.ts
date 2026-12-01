import type { MatchStats } from "./match-stats";

export interface MatchFactor {
  title: string;
  evidence: string;
  reading: string;
  side: "home" | "away" | "even";
}

function value(text: string): number | null {
  if (!text.trim() || text === "-") return null;
  const n = Number(text.replace("%", "").replace(",", "."));
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/** Evidence-only interpretation; this is a fixed-rule model, not a language model. */
export function interpretMatch(data: MatchStats): MatchFactor[] {
  const factors: MatchFactor[] = [];
  const pair = (label: string) => {
    const row = data.stats.find((s) => s.label === label);
    if (!row) return null;
    const home = value(row.home), away = value(row.away);
    return home == null || away == null ? null : { home, away };
  };
  const name = (side: "home" | "away") => side === "home" ? data.homeName : data.awayName;
  const shots = pair("Chutes no gol");
  if (shots) {
    const side = shots.home === shots.away ? "even" : shots.home > shots.away ? "home" : "away";
    factors.push({ title: "Ameaça ao gol", evidence: `Chutes no gol: ${shots.home} × ${shots.away}.`, side,
      reading: side === "even" ? "As equipes têm a mesma quantidade de chutes no alvo; isso não prova equilíbrio na qualidade das chances." : `${name(side)} colocou mais finalizações no alvo. É um sinal de pressão, não uma garantia de gol.` });
  }
  const possession = pair("Posse de bola (%)");
  if (possession) {
    const side = possession.home === possession.away ? "even" : possession.home > possession.away ? "home" : "away";
    factors.push({ title: "Controle da bola", evidence: `Posse: ${possession.home}% × ${possession.away}%.`, side,
      reading: side === "even" ? "Posse dividida. Confira também a produção ofensiva." : `${name(side)} ficou mais tempo com a bola. Posse isolada não mede a qualidade das oportunidades.` });
  }
  const reds = pair("Cartões vermelhos");
  if (reds && (reds.home > 0 || reds.away > 0)) {
    const side = reds.home === reds.away ? "even" : reds.home < reds.away ? "home" : "away";
    factors.push({ title: "Expulsões", evidence: `Vermelhos: ${reds.home} × ${reds.away}.`, side,
      reading: side === "even" ? "Ambas as equipes tiveram o mesmo número de expulsões registrado." : `${name(side)} tem menos expulsões registradas. Confira o lance: cartões de reservas ou comissão não comprovam vantagem numérica em campo.` });
  }
  const home = value(data.homeScore), away = value(data.awayScore);
  if (data.state !== "pre" && home != null && away != null) {
    const side = home === away ? "even" : home > away ? "home" : "away";
    factors.push({ title: data.state === "post" ? "Resultado observado" : "Situação do placar", evidence: `Placar: ${home} × ${away}${data.clock ? ` · ${data.clock}` : ""}.`, side,
      reading: data.state === "post" ? "O resultado já é conhecido: esta leitura é retrospectiva, não um prognóstico pré-jogo." : side === "even" ? "A partida está empatada. Ainda pode haver mudanças até o encerramento." : `${name(side)} está à frente. O placar e o tempo restante mudam o contexto, sem reescrever o palpite pré-jogo.` });
  }
  const goals = data.events.filter((e) => e.type === "gol");
  const lastGoal = goals.at(-1);
  if (lastGoal) factors.push({ title: "Último gol registrado", evidence: `${lastGoal.minute} · ${lastGoal.text}`, side: lastGoal.side ?? "even",
    reading: "Confira como o gol mudou o placar e o ritmo. A lista pode ter atraso ou lances ausentes na fonte." });
  return factors;
}