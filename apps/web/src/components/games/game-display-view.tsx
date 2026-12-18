"use client";

import { useEffect, useState } from "react";
import { Maximize2, Radio } from "lucide-react";
import type {
  DisplayBlindLevel,
  DisplayGameSnapshot,
  GameSnapshot,
} from "@ft-timer/contracts";

import { Button } from "@/components/ui/button";
import { formatChips, formatClock } from "@/lib/game-format";
import { cn } from "@/lib/utils";

export function GameDisplayView({
  game,
  backgroundImageUrl,
  isReconnecting = false,
}: {
  game: DisplayGameSnapshot | GameSnapshot;
  backgroundImageUrl?: string | null;
  isReconnecting?: boolean;
}) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (game.status !== "RUNNING") return;
    const interval = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(interval);
  }, [game.status]);

  const currentLevel = game.structure.levels[game.currentLevelIndex];
  const nextLevel = game.structure.levels[game.currentLevelIndex + 1];
  const nextBreak = game.structure.levels
    .slice(game.currentLevelIndex + 1)
    .find((level) => level.type === "BREAK");
  const remainingMs = getRemainingMs(game, currentLevel, now);
  const nextBreakMs = getNextBreakMs(game, remainingMs);

  return (
    <main className="relative min-h-screen overflow-x-hidden bg-[#050806] text-white xl:h-screen xl:overflow-hidden">
      {backgroundImageUrl ? (
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-cover bg-center"
          style={{
            backgroundImage: `url(${JSON.stringify(backgroundImageUrl)})`,
          }}
        />
      ) : null}
      <div
        aria-hidden="true"
        className={cn(
          "absolute inset-0",
          backgroundImageUrl
            ? "bg-[linear-gradient(110deg,rgba(3,7,4,.92)_0%,rgba(3,7,4,.72)_48%,rgba(3,7,4,.9)_100%)]"
            : "bg-[radial-gradient(circle_at_50%_40%,rgba(50,255,143,.1),transparent_35%)]",
        )}
      />

      <div className="relative z-10 grid min-h-screen gap-3 p-3 sm:gap-4 sm:p-4 lg:grid-cols-2 xl:h-screen xl:min-h-0 xl:grid-cols-[minmax(15.5rem,20vw)_minmax(0,1fr)_minmax(17rem,22vw)] xl:gap-[1vw] xl:p-[1vw]">
        <InfoPanel
          className="order-2 xl:order-none"
          eyebrow="GAME INFO"
          title="토너먼트 현황"
        >
          <InfoRow label="총 참가 인원" value={game.totalPlayers} />
          <InfoRow accent label="남은 플레이어" value={game.playersRemaining} />
          <InfoRow label="엔트리" value={game.entries} />
          <InfoRow label="리바이" value={game.rebuys} />
          <InfoRow label="애드온" value={game.addons} />
        </InfoPanel>

        <section className="order-first flex min-h-[34rem] min-w-0 flex-col overflow-hidden rounded-[1.75rem] border border-white/10 bg-black/35 shadow-2xl backdrop-blur-md lg:col-span-2 xl:order-none xl:col-span-1 xl:min-h-0">
          <header className="flex items-center justify-between gap-4 border-b border-white/10 px-[clamp(1rem,2vw,2rem)] py-[clamp(.8rem,1.5vh,1.25rem)]">
            <div className="min-w-0">
              <h1 className="truncate text-[clamp(1.2rem,1.8vw,2rem)] font-black tracking-[-0.04em]">
                {game.name}
              </h1>
              <p className="mt-1 truncate text-[clamp(.65rem,.8vw,.85rem)] text-white/45">
                {game.structure.name} · {statusText(game.status)}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {isReconnecting ? (
                <span className="flex items-center gap-2 rounded-full border border-amber-400/35 bg-amber-400/10 px-3 py-1.5 text-xs font-bold text-amber-300">
                  재연결 중
                </span>
              ) : game.status === "RUNNING" ? (
                <span className="flex items-center gap-2 rounded-full border border-primary/25 bg-primary/10 px-3 py-1.5 text-xs font-bold text-primary">
                  <Radio className="size-3.5" /> LIVE
                </span>
              ) : (
                <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-bold text-white/60">
                  {statusText(game.status)}
                </span>
              )}
              <Button
                aria-label="전체화면"
                className="text-white hover:bg-white/10 hover:text-white"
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

          <div className="flex flex-1 items-center justify-center px-[clamp(1rem,2.3vw,2.75rem)] py-[clamp(1.5rem,3vh,3rem)] text-center">
            <div className="w-full">
              <p className="text-[clamp(.85rem,1.15vw,1.25rem)] font-black tracking-[0.22em] text-primary">
                {currentLevel?.type === "BREAK"
                  ? "BREAK"
                  : `LEVEL ${blindLevelNumber(game.structure.levels, game.currentLevelIndex)}`}
              </p>
              <p className="mt-[1.5vh] whitespace-nowrap font-mono text-[clamp(5.5rem,12vw,13rem)] font-black leading-[0.82] tracking-[-0.09em] tabular-nums drop-shadow-2xl">
                {formatClock(remainingMs)}
              </p>
              {currentLevel?.type === "BREAK" ? (
                <div className="mx-auto mt-[3vh] max-w-4xl rounded-2xl border border-primary/25 bg-primary/10 px-6 py-5">
                  <p className="text-[clamp(1.3rem,2.4vw,2.8rem)] font-black text-primary">
                    {currentLevel.label ?? "휴식 시간"}
                  </p>
                </div>
              ) : (
                <div className="mx-auto mt-[3vh] grid max-w-5xl grid-cols-3 gap-[clamp(.45rem,1vw,1rem)]">
                  <BlindValue
                    label="SMALL BLIND"
                    value={currentLevel?.smallBlind}
                  />
                  <BlindValue
                    accent
                    label="BIG BLIND"
                    value={currentLevel?.bigBlind}
                  />
                  <BlindValue label="ANTE" value={currentLevel?.ante} />
                </div>
              )}
            </div>
          </div>

          <div className="border-t border-white/10 bg-black/20 px-[clamp(1rem,2vw,2rem)] py-[clamp(1rem,2vh,1.5rem)]">
            <div className="flex items-center justify-between gap-4">
              <p className="text-[clamp(.6rem,.75vw,.8rem)] font-black tracking-[0.18em] text-white/40">
                NEXT {nextLevel?.type === "BREAK" ? "BREAK" : "LEVEL"}
              </p>
              {nextLevel ? (
                <p className="font-mono text-xs text-white/35">
                  {Math.round(nextLevel.durationSeconds / 60)}분
                </p>
              ) : null}
            </div>
            {nextLevel ? (
              nextLevel.type === "BREAK" ? (
                <p className="mt-2 text-[clamp(1rem,1.5vw,1.7rem)] font-black">
                  {nextLevel.label ?? "휴식"}
                </p>
              ) : (
                <div className="mt-2 grid grid-cols-3 gap-3 font-mono text-[clamp(.9rem,1.35vw,1.5rem)] font-black tabular-nums">
                  <NextValue label="SB" value={nextLevel.smallBlind} />
                  <NextValue label="BB" value={nextLevel.bigBlind} />
                  <NextValue label="ANTE" value={nextLevel.ante} />
                </div>
              )
            ) : (
              <p className="mt-2 text-sm text-white/35">마지막 레벨입니다.</p>
            )}
          </div>
        </section>

        <InfoPanel
          className="order-3 xl:order-none"
          eyebrow="CHIP INFO"
          footer={
            <div className="rounded-2xl border border-primary/25 bg-primary/10 px-[clamp(1rem,1.25vw,1.5rem)] py-[clamp(1rem,2vh,1.5rem)]">
              <p className="text-xs font-bold text-primary/75">
                다음 Break까지
              </p>
              <p className="mt-1 font-mono text-[clamp(2rem,3.1vw,3.5rem)] font-black tabular-nums text-primary">
                {currentLevel?.type === "BREAK"
                  ? "진행 중"
                  : nextBreakMs === null
                    ? "—"
                    : formatClock(nextBreakMs)}
              </p>
              <p className="mt-1 truncate text-xs text-white/40">
                {currentLevel?.type === "BREAK"
                  ? (currentLevel.label ?? "휴식 진행 중")
                  : nextBreak
                    ? (nextBreak.label ?? "휴식")
                    : "예정된 휴식 없음"}
              </p>
            </div>
          }
          title="칩과 다음 휴식"
        >
          <InfoRow label="예약칩 밸류" value={game.reservationChipValue} />
          <InfoRow label="예약칩 횟수" value={game.reservationChipCount} />
          <InfoRow label="리바이 밸류" value={game.rebuyChipValue} />
          <InfoRow label="참가칩 밸류" value={game.entryChipValue} />
          <InfoRow label="전체 칩" value={game.totalChips} />
          <InfoRow accent label="칩 애버리지" value={game.chipAverage} />
        </InfoPanel>
      </div>
    </main>
  );
}

function InfoPanel({
  className,
  eyebrow,
  title,
  footer,
  children,
}: {
  className?: string;
  eyebrow: string;
  title: string;
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <aside
      className={cn(
        "flex min-w-0 flex-col rounded-[1.5rem] border border-white/10 bg-black/45 p-[clamp(.85rem,1.15vw,1.35rem)] shadow-xl backdrop-blur-md",
        className,
      )}
    >
      <div className="mb-[clamp(.65rem,1.2vh,1rem)] px-1">
        <p className="text-[clamp(.58rem,.72vw,.78rem)] font-black tracking-[0.2em] text-primary">
          {eyebrow}
        </p>
        <h2 className="mt-1 text-[clamp(.9rem,1.05vw,1.15rem)] font-black">
          {title}
        </h2>
      </div>
      <div className="divide-y divide-white/10 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.035]">
        {children}
      </div>
      {footer ? <div className="mt-3 xl:mt-auto xl:pt-3">{footer}</div> : null}
    </aside>
  );
}

function InfoRow({
  label,
  value,
  accent = false,
}: {
  label: string;
  value: number;
  accent?: boolean;
}) {
  return (
    <div className="flex min-h-[3rem] items-center justify-between gap-3 px-[clamp(.85rem,1.1vw,1.25rem)] py-[clamp(.55rem,1vh,.9rem)]">
      <span className="text-[clamp(.65rem,.77vw,.84rem)] font-semibold text-white/48">
        {label}
      </span>
      <strong
        className={cn(
          "shrink-0 font-mono text-[clamp(.9rem,1.2vw,1.35rem)] font-black tabular-nums",
          accent && "text-primary",
        )}
      >
        {value.toLocaleString("ko-KR")}
      </strong>
    </div>
  );
}

function BlindValue({
  label,
  value,
  accent = false,
}: {
  label: string;
  value: number | null | undefined;
  accent?: boolean;
}) {
  return (
    <div className="min-w-0 rounded-[clamp(.8rem,1.2vw,1.35rem)] bg-white/[0.055] px-[clamp(.5rem,1.2vw,1.4rem)] py-[clamp(.85rem,2vh,1.5rem)] ring-1 ring-white/10">
      <p className="truncate text-[clamp(.48rem,.7vw,.78rem)] font-bold tracking-[0.12em] text-white/42">
        {label}
      </p>
      <p
        className={cn(
          "mt-2 truncate font-mono text-[clamp(1.6rem,3.2vw,3.6rem)] font-black tabular-nums",
          accent && "text-primary",
        )}
      >
        {formatChips(value ?? null)}
      </p>
    </div>
  );
}

function NextValue({ label, value }: { label: string; value: number | null }) {
  return (
    <p className="truncate">
      <span className="mr-2 text-[.65em] text-white/35">{label}</span>
      {formatChips(value)}
    </p>
  );
}

function statusText(status: GameSnapshot["status"]): string {
  return {
    RUNNING: "게임 진행 중",
    PAUSED: "일시정지",
    DRAFT: "시작 대기",
    FINISHED: "게임 종료",
    CANCELED: "취소됨",
  }[status];
}

function getRemainingMs(
  game: DisplayGameSnapshot | GameSnapshot,
  currentLevel: DisplayBlindLevel | undefined,
  now: number,
): number {
  if (game.status === "FINISHED" || game.status === "CANCELED") return 0;
  if (game.status === "PAUSED") return game.pausedRemainingMs ?? 0;
  if (game.phaseEndsAt) {
    const clockOffsetMs =
      "clockOffsetMs" in game ? Number(game.clockOffsetMs) : 0;
    const effectiveNow = Math.max(
      now,
      Date.parse(game.serverNow) - clockOffsetMs,
    );
    return Date.parse(game.phaseEndsAt) - (effectiveNow + clockOffsetMs);
  }
  return (currentLevel?.durationSeconds ?? 0) * 1_000;
}

function getNextBreakMs(
  game: DisplayGameSnapshot | GameSnapshot,
  remainingMs: number,
): number | null {
  if (game.status === "FINISHED" || game.status === "CANCELED") return null;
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

function blindLevelNumber(levels: DisplayBlindLevel[], index: number): number {
  return levels.slice(0, index + 1).filter((level) => level.type === "BLIND")
    .length;
}
