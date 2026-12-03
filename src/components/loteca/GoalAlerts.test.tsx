import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GoalAlerts } from "./GoalAlerts";
import type { GoalGame } from "@/lib/loteca/goals";

const start = vi.fn();

class MockAudioContext {
  state = "running";
  currentTime = 0;
  destination = {};
  resume = vi.fn().mockResolvedValue(undefined);
  close = vi.fn().mockResolvedValue(undefined);
  createOscillator() {
    return {
      type: "sine",
      frequency: { setValueAtTime: vi.fn() },
      connect: vi.fn(),
      start,
      stop: vi.fn(),
    };
  }
  createGain() {
    return {
      gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
      connect: vi.fn(),
    };
  }
}

function game(homeScore: number): GoalGame {
  return {
    contest: 1286,
    seq: 4,
    home_name: "Casa",
    away_name: "Visitante",
    home_score: homeScore,
    away_score: 0,
    state: "in",
    clock: "32'",
    events: [],
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  start.mockClear();
});

describe("avisos de gol", () => {
  it("não mostra gol antigo e avisa o jogo quando chega um placar novo", async () => {
    const { rerender } = render(<GoalAlerts games={[game(1)]} contest={1286} />);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    rerender(<GoalAlerts games={[game(2)]} contest={1286} />);

    expect(await screen.findByRole("alert")).toHaveTextContent("Gol · Jogo 04");
    expect(screen.getByRole("alert")).toHaveTextContent("Casa 2 × 0 Visitante");
  });

  it("ativa o áudio por toque e toca o som somente para um gol novo", async () => {
    vi.stubGlobal("AudioContext", MockAudioContext);
    const { rerender } = render(<GoalAlerts games={[game(0)]} contest={1286} />);
    fireEvent.click(screen.getByRole("button", { name: "Ativar som" }));
    await screen.findByRole("button", { name: "Desativar som" });
    expect(start).not.toHaveBeenCalled();

    rerender(<GoalAlerts games={[game(1)]} contest={1286} />);

    await waitFor(() => expect(start).toHaveBeenCalledTimes(3));
  });
});
