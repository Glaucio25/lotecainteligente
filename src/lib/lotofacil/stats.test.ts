import { describe, it, expect } from "vitest";
import { delays, frequency, generateBets, parity, repeating, sumRanges } from "./stats";
const d = (...numbers: number[]) => ({ numbers });
describe("lotofácil", () => {
  it("aposta tem 15 dezenas únicas de 1 a 25", () => {
    for (const b of generateBets(50)) { expect(new Set(b).size).toBe(15); expect(Math.min(...b)).toBeGreaterThanOrEqual(1); expect(Math.max(...b)).toBeLessThanOrEqual(25); }
    expect(generateBets(3)).toHaveLength(3);
  });
  it("frequência, repetição e atraso", () => {
    const draws = [d(1, 2, 3), d(1, 2), d(1, 4)]; // mais recente primeiro
    expect(frequency(draws).find((x) => x.n === 1)!.count).toBe(3);
    expect(repeating(draws)).toEqual([{ n: 1, streak: 3 }, { n: 2, streak: 2 }, { n: 3, streak: 1 }]);
    const dl = delays(draws);
    expect(dl.find((x) => x.n === 4)!.delay).toBe(2);
    expect(dl.find((x) => x.n === 5)!.delay).toBe(3);
  });
  it("par/ímpar e soma", () => {
    expect(parity([d(2, 4, 1)])[0]).toMatchObject({ evens: 2, odds: 13, count: 1 });
    expect(sumRanges([d(100, 95)])[0]).toMatchObject({ from: 190, to: 199 });
  });
});
