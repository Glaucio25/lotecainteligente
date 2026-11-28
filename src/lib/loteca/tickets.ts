import { ticketCost, validateTicket, type Outcome } from "./model";

export interface SavedTicket {
  id: string; contest: number; strategy: string; created_at: string;
  picks: { seq: number; outcomes: Outcome[] }[];
  doubles: number; triples: number; combinations: number; cost: number;
}
const KEY = "loteca-tickets";
export function listTickets(): SavedTicket[] {
  const raw = localStorage.getItem(KEY);
  if (!raw) return [];
  try { const tickets: unknown = JSON.parse(raw); return Array.isArray(tickets) ? tickets as SavedTicket[] : []; }
  catch { return []; }
}
export function saveTicket(input: Pick<SavedTicket, "contest" | "strategy" | "picks">): SavedTicket {
  if (input.picks.length !== 14 || new Set(input.picks.map((p) => p.seq)).size !== 14
    || input.picks.some((p) => !Number.isInteger(p.seq) || p.seq < 1 || p.seq > 14 || p.outcomes.length < 1 || p.outcomes.length > 3
      || new Set(p.outcomes).size !== p.outcomes.length || p.outcomes.some((o) => !["1", "X", "2"].includes(o)))) {
    throw new Error("O volante precisa de 14 jogos com resultados válidos.");
  }
  const doubles = input.picks.filter((p) => p.outcomes.length === 2).length;
  const triples = input.picks.filter((p) => p.outcomes.length === 3).length;
  const error = validateTicket(doubles, triples);
  if (error) throw new Error(error);
  const ticket = { ...input, id: crypto.randomUUID(), created_at: new Date().toISOString(), doubles, triples, ...ticketCost(doubles, triples) };
  localStorage.setItem(KEY, JSON.stringify([ticket, ...listTickets()].slice(0, 20)));
  return ticket;
}