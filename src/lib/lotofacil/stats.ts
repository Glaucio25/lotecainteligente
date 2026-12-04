export type Draw = { number: number; draw_date: string | null; numbers: number[]; prizes: Prize[] };
export type Prize = { faixa: string; ganhadores: number; valor: number };
export const ALL = Array.from({ length: 25 }, (_, i) => i + 1);

/** Contagem de vezes que cada dezena (1..25) saiu. `draws` em qualquer ordem. */
export function frequency(draws: Pick<Draw, "numbers">[]) {
  const c = new Map(ALL.map((n) => [n, 0]));
  for (const d of draws) for (const n of d.numbers) c.set(n, (c.get(n) ?? 0) + 1);
  return ALL.map((n) => ({ n, count: c.get(n)! }));
}
export const mostFrequent = (draws: Pick<Draw, "numbers">[]) => frequency(draws).sort((a, b) => b.count - a.count || a.n - b.n);
export const leastFrequent = (draws: Pick<Draw, "numbers">[]) => frequency(draws).sort((a, b) => a.count - b.count || a.n - b.n);

/** Concursos consecutivos, a partir do mais recente, em que cada dezena saiu. `draws` do mais recente ao mais antigo. */
export function repeating(draws: Pick<Draw, "numbers">[]) {
  return ALL.map((n) => { let s = 0; for (const d of draws) { if (d.numbers.includes(n)) s++; else break; } return { n, streak: s }; })
    .filter((x) => x.streak > 0).sort((a, b) => b.streak - a.streak || a.n - b.n);
}
/** Quantos concursos cada dezena está sem sair. `draws` do mais recente ao mais antigo. */
export function delays(draws: Pick<Draw, "numbers">[]) {
  return ALL.map((n) => { const i = draws.findIndex((d) => d.numbers.includes(n)); return { n, delay: i < 0 ? draws.length : i }; })
    .sort((a, b) => b.delay - a.delay || a.n - b.n);
}
export function parity(draws: Pick<Draw, "numbers">[]) {
  const m = new Map<number, number>();
  for (const d of draws) { const e = d.numbers.filter((n) => n % 2 === 0).length; m.set(e, (m.get(e) ?? 0) + 1); }
  return [...m].map(([evens, count]) => ({ evens, odds: 15 - evens, count, pct: draws.length ? (count / draws.length) * 100 : 0 })).sort((a, b) => b.count - a.count);
}
/** Faixas de soma de 10 em 10 (ex.: 190–199). */
export function sumRanges(draws: Pick<Draw, "numbers">[]) {
  const m = new Map<number, number>();
  for (const d of draws) { const s = d.numbers.reduce((a, b) => a + b, 0); const k = Math.floor(s / 10) * 10; m.set(k, (m.get(k) ?? 0) + 1); }
  return [...m].map(([from, count]) => ({ from, to: from + 9, count, pct: draws.length ? (count / draws.length) * 100 : 0 })).sort((a, b) => b.count - a.count);
}
/** Gera apostas com 15 dezenas únicas entre 1 e 25, ordenadas. */
export function generateBets(qty: number, rnd: () => number = Math.random) {
  const q = Math.max(1, Math.min(100, Math.floor(qty) || 1));
  return Array.from({ length: q }, () => {
    const pool = [...ALL];
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = pool[i]!; pool[i] = pool[j]!; pool[j] = t; }
    return pool.slice(0, 15).sort((a, b) => a - b);
  });
}
export const pad = (n: number) => String(n).padStart(2, "0");
