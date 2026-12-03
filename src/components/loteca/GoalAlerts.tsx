import { useEffect, useRef, useState } from "react";
import { Volume2, VolumeX, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { detectGoalAlerts, type GoalAlert, type GoalGame } from "@/lib/loteca/goals";

function ringGoal(context: AudioContext) {
  const start = context.currentTime;
  [523.25, 659.25, 783.99].forEach((frequency, index) => {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const at = start + index * 0.14;
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(frequency, at);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.22, at + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.22);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(at);
    oscillator.stop(at + 0.23);
  });
}

export function GoalAlerts({ games, contest }: { games: GoalGame[]; contest: number | null }) {
  const [soundOn, setSoundOn] = useState(false);
  const [alerts, setAlerts] = useState<GoalAlert[]>([]);
  const previousGames = useRef<GoalGame[]>([]);
  const previousContest = useRef<number | null>(contest);
  const audio = useRef<AudioContext | null>(null);

  useEffect(() => () => {
    if (audio.current) void audio.current.close();
  }, []);

  useEffect(() => {
    if (previousContest.current !== contest) {
      previousContest.current = contest;
      previousGames.current = games;
      setAlerts([]);
      return;
    }
    const fresh = detectGoalAlerts(previousGames.current, games);
    previousGames.current = games;
    if (!fresh.length) return;

    setAlerts((current) => [
      ...fresh,
      ...current.filter((old) => !fresh.some((item) => item.id === old.id)),
    ].slice(0, 3));

    for (const alert of fresh) {
      toast(`⚽ ${alert.goals > 1 ? `${alert.goals} GOLS` : "GOL"}: ${alert.homeName} x ${alert.awayName}`, {
        description: `Jogo ${String(alert.seq).padStart(2, "0")} · ${alert.homeScore} × ${alert.awayScore}${alert.minute ? ` · ${alert.minute}` : ""}`,
        duration: 10_000,
      });
    }

    if (soundOn && audio.current) {
      const context = audio.current;
      if (context.state === "suspended") {
        void context.resume().then(() => ringGoal(context)).catch(() => setSoundOn(false));
      } else {
        ringGoal(context);
      }
    }
  }, [games, contest, soundOn]);

  const toggleSound = async () => {
    if (soundOn) {
      setSoundOn(false);
      return;
    }
    try {
      const context = audio.current ?? new AudioContext();
      audio.current = context;
      await context.resume();
      setSoundOn(true);
      toast.success("Som dos gols ativado para este concurso.");
    } catch {
      setSoundOn(false);
      toast.error("O navegador bloqueou o áudio. Toque em Ativar som para tentar novamente.");
    }
  };

  return (
    <section className="mb-5 space-y-3" aria-label="Alertas de gol">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-3">
        <div>
          <p className="text-sm font-semibold">Alertas de gol deste concurso</p>
          <p className="text-xs text-muted-foreground">{soundOn ? "Som ativado. O aviso aparecerá assim que o placar novo chegar da fonte." : "O aviso visual já funciona; ative o som com um toque."}</p>
        </div>
        <Button size="sm" variant={soundOn ? "secondary" : "default"} onClick={() => { void toggleSound(); }} aria-pressed={soundOn}>
          {soundOn ? <Volume2 /> : <VolumeX />}{soundOn ? "Desativar som" : "Ativar som"}
        </Button>
      </div>
      <div aria-live="assertive" aria-atomic="false" className="space-y-2">
        {alerts.map((alert) => (
          <div key={alert.id} role="alert" className="flex items-start justify-between gap-3 rounded-lg border border-primary bg-card p-4">
            <div>
              <p className="font-display text-2xl font-bold uppercase text-primary">⚽ {alert.goals > 1 ? `${alert.goals} gols` : "Gol"} · Jogo {String(alert.seq).padStart(2, "0")}</p>
              <p className="mt-1 font-semibold">{alert.homeName} <span className="font-mono text-primary">{alert.homeScore} × {alert.awayScore}</span> {alert.awayName}</p>
              <p className="mt-1 text-xs text-muted-foreground">{[alert.minute, alert.player].filter(Boolean).join(" · ") || "Placar atualizado pela fonte esportiva"}</p>
            </div>
            <Button size="icon" variant="ghost" aria-label="Fechar alerta de gol" onClick={() => setAlerts((current) => current.filter((item) => item.id !== alert.id))}><X /></Button>
          </div>
        ))}
      </div>
    </section>
  );
}
