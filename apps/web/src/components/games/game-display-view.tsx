"use client";

import { useEffect, useState } from "react";
import { Maximize2, Radio } from "lucide-react";
import type { BlindLevel, GameSnapshot } from "@ft-timer/contracts";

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
  const remainingMs = getRemainingMs(game, currentLevel, now);
  const nextBreakMs = getNextBreakMs(game, remainingMs);

  return (
    <main className="min-h-screen overflow-hidden bg-[#060907] text-white lg:grid lg:h-screen lg:min-h-0 lg:grid-cols-[22vw_minmax(0,1fr)_24vw]">
      <aside className="border-r border-white/[0.08] bg-white/[0.025] lg:overflow-y-auto">
        <div className="sticky top-0 z-10 border-b border-white/[0.08] bg-[#090d0a]/95 px-[1.4vw] py-[2vh] backdrop-blur">
          <p className="text-[clamp(0.55rem,0.75vw,0.8rem)] font-black tracking-[0.2em] text-primary">
            BLIND STRUCTURE
          </p>
          <h2 className="mt-1 truncate text-[clamp(0.9rem,1.15vw,1.25rem)] font-black">
            {game.structure.name}
          </h2>
        </div>
        <div className="space-y-[0.7vh] p-[1vw]">
          {game.structure.levels.map((level, index) => (
            <StructureRow
              active={index === game.currentLevelIndex}
              key={level.id}
              level={level}
              levelNumber={blindLevelNumber(game.structure.levels, index)}
            />
          ))}
        </div>
      </aside>

      <section className="relative flex min-h-screen min-w-0 flex-col lg:min-h-0">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_38%,rgba(74,255,159,0.11),transparent_40%)]" />
        <header className="relative flex items-center justify-between border-b border-white/[0.08] px-[2vw] py-[1.7vh]">
          <div className="min-w-0">
            <h1 className="truncate text-[clamp(1.1rem,1.8vw,2rem)] font-black tracking-[-0.035em]">
              {game.name}
            </h1>
            <p className="mt-1 text-[clamp(0.6rem,0.8vw,0.85rem)] text-white/38">
              {game.status === "RUNNING"
                ? "게임 진행 중"
                : game.status === "PAUSED"
                  ? "일시정지"
                  : game.status === "DRAFT"
                    ? "시작 대기"
                    : "게임 종료"}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3 py-1.5 text-[clamp(0.55rem,0.7vw,0.75rem)] font-bold text-primary">
              <Radio className="size-3.5" /> LIVE
            </span>
            <Button
              aria-label="전체화면"
              className="text-white"
              onClick={() =>
                void document.documentElement.requestFullscreen?.()
              }
              size="icon"
              type="button"
              variant="ghost"
            >
              <Maximize2 />
            </Button>
          </div>
        </header>

        <div className="relative grid flex-1 place-items-center px-[2.2vw] py-[2vh] text-center">
          <div className="w-full">
            <p className="text-[clamp(0.75rem,1.05vw,1.1rem)] font-black tracking-[0.22em] text-primary">
              {currentLevel?.type === "BREAK"
                ? "BREAK"
                : `LEVEL ${blindLevelNumber(game.structure.levels, game.currentLevelIndex)}`}
            </p>
            <p className="mt-[1vh] font-mono text-[clamp(6rem,14vw,13rem)] font-black leading-[0.86] tracking-[-0.08em] tabular-nums">
              {formatClock(remainingMs)}
            </p>
            {currentLevel?.type === "BREAK" ? (
              <div className="mx-auto mt-[3vh] max-w-4xl rounded-[1.5vw] border border-primary/20 bg-primary/[0.07] px-[2vw] py-[2.5vh]">
                <p className="text-[clamp(1.3rem,2.5vw,2.8rem)] font-black text-primary">
                  {currentLevel.label ?? "휴식 시간"}
                </p>
              </div>
            ) : (
              <div className="mx-auto mt-[3vh] grid max-w-5xl grid-cols-3 gap-[1vw]">
                <BlindValue
                  label="SMALL BLIND"
                  value={formatChips(currentLevel?.smallBlind ?? null)}
                />
                <BlindValue
                  accent
                  label="BIG BLIND"
                  value={formatChips(currentLevel?.bigBlind ?? null)}
                />
                <BlindValue
                  label="ANTE"
                  value={formatChips(currentLevel?.ante ?? null)}
                />
              </div>
            )}
          </div>
        </div>

        <div className="relative border-t border-white/[0.08] px-[2vw] py-[1.8vh]">
          <p className="text-[clamp(0.55rem,0.75vw,0.8rem)] font-black tracking-[0.18em] text-white/35">
            NEXT {nextLevel?.type === "BREAK" ? "BREAK" : "LEVEL"}
          </p>
          {nextLevel ? (
            <div className="mt-2 flex items-baseline justify-between gap-5">
              <p className="truncate text-[clamp(1rem,1.5vw,1.7rem)] font-black">
                {nextLevel.type === "BREAK"
                  ? (nextLevel.label ?? "휴식")
                  : `${formatChips(nextLevel.smallBlind)} / ${formatChips(nextLevel.bigBlind)} / ${formatChips(nextLevel.ante)}`}
              </p>
              <p className="shrink-0 font-mono text-[clamp(0.8rem,1vw,1.1rem)] text-white/35">
                {Math.round(nextLevel.durationSeconds / 60)}분
              </p>
            </div>
          ) : (
            <p className="mt-2 text-white/35">마지막 레벨입니다.</p>
          )}
        </div>
      </section>

      <aside className="border-l border-white/[0.08] bg-white/[0.025] p-[1.2vw] lg:overflow-y-auto">
        <p className="px-1 py-[0.8vh] text-[clamp(0.55rem,0.75vw,0.8rem)] font-black tracking-[0.2em] text-primary">
          TOURNAMENT INFO
        </p>
        <div className="mt-[1vh] divide-y divide-white/[0.08] overflow-hidden rounded-[1.3vw] border border-white/[0.08] bg-white/[0.025]">
          <InfoValue label="총 참가 인원" value={game.totalPlayers} />
          <InfoValue label="남은 플레이어" value={game.playersRemaining} />
          <InfoValue label="엔트리" value={game.entries} />
          <InfoValue label="리바이" value={game.rebuys} />
          <InfoValue label="애드온" value={game.addons} />
          <InfoValue label="전체 칩" value={game.totalChips} />
          <InfoValue accent label="칩 애버리지" value={game.chipAverage} />
        </div>
        <div className="mt-[1.2vh] rounded-[1.3vw] border border-primary/20 bg-primary/[0.07] px-[1.3vw] py-[2vh]">
          <p className="text-[clamp(0.55rem,0.72vw,0.78rem)] font-bold text-primary/70">
            다음 Break까지
          </p>
          <p className="mt-1 font-mono text-[clamp(1.8rem,3.2vw,3.4rem)] font-black tabular-nums text-primary">
            {currentLevel?.type === "BREAK"
              ? "진행 중"
              : nextBreakMs === null
                ? "—"
                : formatClock(nextBreakMs)}
          </p>
        </div>
      </aside>
    </main>
  );
}

function StructureRow({
  level,
  levelNumber,
  active,
}: {
  level: BlindLevel;
  levelNumber: number;
  active: boolean;
}) {
  return (
    <div
      className={`rounded-[0.8vw] border px-[0.9vw] py-[1vh] transition ${
        active
          ? "border-primary/35 bg-primary/12 shadow-[inset_3px_0_0_var(--primary)]"
          : "border-transparent bg-white/[0.025] text-white/48"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className={`text-[clamp(0.55rem,0.72vw,0.78rem)] font-black ${active ? "text-primary" : ""}`}
        >
          {level.type === "BREAK" ? "BREAK" : `LEVEL ${levelNumber}`}
        </span>
        <span className="font-mono text-[clamp(0.5rem,0.65vw,0.7rem)]">
          {Math.round(level.durationSeconds / 60)}분
        </span>
      </div>
      <p className="mt-1 truncate font-mono text-[clamp(0.72rem,1vw,1.05rem)] font-black">
        {level.type === "BREAK"
          ? (level.label ?? "휴식")
          : `${formatChips(level.smallBlind)} / ${formatChips(level.bigBlind)} / ${formatChips(level.ante)}`}
      </p>
    </div>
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
    <div className="rounded-[1.3vw] bg-white/[0.045] px-[1.5vw] py-[2.3vh] ring-1 ring-white/[0.08]">
      <p className="text-[clamp(0.55rem,0.78vw,0.84rem)] font-bold tracking-[0.15em] text-white/36">
        {label}
      </p>
      <p
        className={`mt-2 font-mono text-[clamp(1.8rem,3.7vw,4rem)] font-black ${accent ? "text-primary" : ""}`}
      >
        {value}
      </p>
    </div>
  );
}

function InfoValue({
  label,
  value,
  accent = false,
}: {
  label: string;
  value: number;
  accent?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3 px-[1.2vw] py-[1.25vh]">
      <span className="text-[clamp(0.6rem,0.8vw,0.85rem)] font-semibold text-white/42">
        {label}
      </span>
      <strong
        className={`font-mono text-[clamp(0.9rem,1.35vw,1.45rem)] font-black ${accent ? "text-primary" : ""}`}
      >
        {value.toLocaleString("ko-KR")}
      </strong>
    </div>
  );
}

function getRemainingMs(
  game: GameSnapshot,
  currentLevel: BlindLevel | undefined,
  now: number,
): number {
  if (game.status === "PAUSED") return game.pausedRemainingMs ?? 0;
  if (game.phaseEndsAt) {
    return (
      Date.parse(game.phaseEndsAt) -
      (now + ("clockOffsetMs" in game ? Number(game.clockOffsetMs) : 0))
    );
  }
  return (currentLevel?.durationSeconds ?? 0) * 1_000;
}

function getNextBreakMs(
  game: GameSnapshot,
  remainingMs: number,
): number | null {
  if (game.structure.levels[game.currentLevelIndex]?.type === "BREAK") return 0;
  let total = Math.max(0, remainingMs);
  for (
    let index = game.currentLevelIndex + 1;
    index < game.structure.levels.length;
    index += 1
  ) {
    const level = game.structure.levels[index];
    if (!level) continue;
    if (level.type === "BREAK") return total;
    total += level.durationSeconds * 1_000;
  }
  return null;
}

function blindLevelNumber(levels: BlindLevel[], index: number): number {
  return levels.slice(0, index + 1).filter((level) => level.type === "BLIND")
    .length;
}
