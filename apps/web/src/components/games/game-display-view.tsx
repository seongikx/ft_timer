"use client";

import { useEffect, useState } from "react";
import { Maximize2, Radio, UsersRound, Volume2 } from "lucide-react";
import type { GameSnapshot } from "@ft-timer/contracts";

import { Button } from "@/components/ui/button";
import { formatChips, formatClock } from "@/lib/game-format";

export function GameDisplayView({ game }: { game: GameSnapshot }) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(interval);
  }, []);

  const currentLevel = game.structure.levels[game.currentLevelIndex];
  const nextLevel = game.structure.levels[game.currentLevelIndex + 1];
  const remainingMs =
    game.status === "PAUSED"
      ? (game.pausedRemainingMs ?? 0)
      : game.phaseEndsAt
        ? Date.parse(game.phaseEndsAt) -
          (now + ("clockOffsetMs" in game ? Number(game.clockOffsetMs) : 0))
        : (currentLevel?.durationSeconds ?? 0) * 1_000;

  return (
    <main className="relative flex min-h-screen flex-col overflow-hidden bg-[#070a08] text-white">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_52%_35%,rgba(74,255,159,0.09),transparent_38%)]" />
      <header className="relative flex items-center justify-between border-b border-white/[0.07] px-[3vw] py-[2vh]">
        <div>
          <p className="text-[clamp(0.65rem,1vw,1rem)] font-black tracking-[0.2em] text-primary">
            {currentLevel?.type === "BREAK"
              ? "BREAK"
              : `LEVEL ${game.currentLevelIndex + 1}`}
          </p>
          <h1 className="mt-1 truncate text-[clamp(1rem,1.8vw,2rem)] font-black">
            {game.name}
          </h1>
        </div>
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3 py-1.5 text-xs font-bold text-primary">
            <Radio className="size-3.5" /> 실시간
          </span>
          <Button
            aria-label="전체화면"
            className="text-white"
            onClick={() => void document.documentElement.requestFullscreen?.()}
            size="icon"
            variant="ghost"
          >
            <Maximize2 />
          </Button>
        </div>
      </header>

      <section className="relative grid flex-1 place-items-center px-[3vw] py-[2vh] text-center">
        <div className="w-full">
          <p className="text-[clamp(0.7rem,1.1vw,1.1rem)] font-bold tracking-[0.22em] text-white/38">
            {game.status === "PAUSED"
              ? "PAUSED"
              : currentLevel?.type === "BREAK"
                ? (currentLevel.label ?? "BREAK TIME")
                : "BLIND LEVEL"}
          </p>
          <p className="mt-[1vh] font-mono text-[clamp(6rem,20vw,18rem)] font-black leading-[0.88] tracking-[-0.085em] tabular-nums">
            {formatClock(remainingMs)}
          </p>
          {currentLevel?.type === "BREAK" ? (
            <div className="mx-auto mt-[3vh] max-w-3xl rounded-[2vw] border border-primary/15 bg-primary/[0.07] px-[3vw] py-[2.5vh]">
              <p className="text-[clamp(1rem,2.2vw,2.4rem)] font-black text-primary">
                잠시 후 게임을 재개합니다
              </p>
              {nextLevel && (
                <p className="mt-2 text-[clamp(0.8rem,1.2vw,1.2rem)] text-white/46">
                  다음 {formatChips(nextLevel.smallBlind)} /{" "}
                  {formatChips(nextLevel.bigBlind)} · ANTE{" "}
                  {formatChips(nextLevel.ante)}
                </p>
              )}
            </div>
          ) : (
            <div className="mx-auto mt-[3vh] grid max-w-5xl grid-cols-[1fr_auto_1fr] items-center rounded-[2vw] bg-white/[0.045] px-[3vw] py-[2.5vh] ring-1 ring-white/[0.08]">
              <BlindValue
                label="SMALL BLIND"
                value={formatChips(currentLevel?.smallBlind ?? null)}
              />
              <span className="h-[8vh] w-px bg-white/10" />
              <BlindValue
                label="BIG BLIND · ANTE"
                value={`${formatChips(currentLevel?.bigBlind ?? null)} · ${formatChips(currentLevel?.ante ?? null)}`}
                accent
              />
            </div>
          )}
        </div>
      </section>

      <footer className="relative grid grid-cols-4 border-t border-white/[0.07]">
        <FooterValue
          icon={UsersRound}
          label="남은 플레이어"
          value={`${game.playersRemaining} / ${game.entries + game.rebuys}`}
        />
        <FooterValue
          label="엔트리 · 리바이"
          value={`${game.entries} · ${game.rebuys}`}
        />
        <FooterValue
          label="칩 애버리지"
          value={formatChips(game.chipAverage)}
        />
        <FooterValue
          icon={Volume2}
          label="전체 칩"
          value={formatChips(game.totalChips)}
        />
      </footer>
    </main>
  );
}

function BlindValue({
  label,
  value,
  accent = false,
}: {
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <div>
      <p className="text-[clamp(0.6rem,0.9vw,0.9rem)] font-bold tracking-[0.16em] text-white/36">
        {label}
      </p>
      <p
        className={`mt-2 font-mono text-[clamp(2rem,5vw,5.5rem)] font-black ${accent ? "text-primary" : ""}`}
      >
        {value}
      </p>
    </div>
  );
}

function FooterValue({
  icon: Icon,
  label,
  value,
}: {
  icon?: typeof UsersRound;
  label: string;
  value: string;
}) {
  return (
    <div className="border-r border-white/[0.07] px-[2.5vw] py-[2vh] last:border-r-0">
      {Icon && (
        <Icon className="mb-2 size-[clamp(0.8rem,1.2vw,1.2rem)] text-primary" />
      )}
      <p className="text-[clamp(0.55rem,0.8vw,0.8rem)] font-semibold text-white/35">
        {label}
      </p>
      <p className="mt-1 font-mono text-[clamp(0.9rem,1.7vw,1.8rem)] font-black">
        {value}
      </p>
    </div>
  );
}
