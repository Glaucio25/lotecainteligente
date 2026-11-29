import { beforeEach, expect, it } from "vitest";
import { listTickets, saveTicket } from "./tickets";
import type { Outcome } from "./model";

beforeEach(() => localStorage.clear());
const picks = () => Array.from({ length: 14 }, (_, i) => ({ seq: i + 1, outcomes: (i < 2 ? ["1", "X"] : ["1"]) as Outcome[] }));
it("reads back a saved 14-game ticket with two doubles costing R$8", () => {
  const saved = saveTicket({ contest: 1285, strategy: "equilibrada", picks: picks() });
  expect(listTickets()[0]).toEqual(saved);
  expect(saved.cost).toBe(8);
  expect(saved.combinations).toBe(4);
});
it("rejects duplicate game numbers", () => {
  const invalid = picks(); invalid[0] = { seq: 2, outcomes: ["1"] };
  expect(() => saveTicket({ contest: 1285, strategy: "manual", picks: invalid })).toThrow();
});