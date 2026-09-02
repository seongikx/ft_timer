"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  CircleMinus,
  CirclePlus,
  LoaderCircle,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  UsersRound,
} from "lucide-react";
import { toast } from "sonner";
import type { GameCommandInput, GameSnapshot } from "@ft-timer/contracts";

import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { apiFetch } from "@/lib/api";
import { synchronizeGameSnapshot } from "@/lib/game-clock";
import { formatChips, formatClock } from "@/lib/game-format";
import { cn } from "@/lib/utils";

export function GameController({ gameId }: { gameId: string }) {
  const queryClient = useQueryClient();
  const [now, setNow] = useState(() => Date.now());
  const reconciledRevision = useRef<number | null>(null);
  const game = useQuery({
    queryKey: ["game", gameId],
    queryFn: async () =>
      synchronizeGameSnapshot(await apiFetch<GameSnapshot>(`/games/${gameId}`)),
    refetchInterval: 15_000,
  });
  const command = useMutation({
    mutationFn: (input: GameCommandInput) =>
      apiFetch<GameSnapshot>(`/games/${gameId}/commands`, {
        method: "POST",
        body: JSON.stringify(input),
      }).then(synchronizeGameSnapshot),
    onSuccess: (snapshot) => {
      queryClient.setQueryData(["game", gameId], snapshot);
      void queryClient.invalidateQueries({
        queryKey: ["games", snapshot.organizationId],
      });
    },
    onError: (error: Error) => {
      toast.error(error.message);
      void queryClient.invalidateQueries({ queryKey: ["game", gameId] });
    },
  });
  const reconcile = useMutation({
    mutationFn: (expectedRevision: number) =>
      apiFetch<GameSnapshot>(`/games/${gameId}/reconcile`, {
        method: "POST",
        body: JSON.stringify({ expectedRevision }),
      }).then(synchronizeGameSnapshot),
    onSuccess: (snapshot) =>
      queryClient.setQueryData(["game", gameId], snapshot),
    onError: () =>
      void queryClient.invalidateQueries({ queryKey: ["game", gameId] }),
  });

  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(interval);
  }, []);

  const snapshot = game.data;
  const remainingMs = snapshot?.phaseEndsAt
    ? Date.parse(snapshot.phaseEndsAt) - (now + snapshot.clockOffsetMs)
    : (snapshot?.pausedRemainingMs ??
      (snapshot?.structure.levels[snapshot.currentLevelIndex]
        ?.durationSeconds ?? 0) * 1_000);

  useEffect(() => {
    if (
      snapshot?.status === "RUNNING" &&
      remainingMs <= 0 &&
      reconciledRevision.current !== snapshot.revision &&
      !reconcile.isPending
    ) {
      reconciledRevision.current = snapshot.revision;
      reconcile.mutate(snapshot.revision);
    }
  }, [reconcile, remainingMs, snapshot]);

  if (game.isPending) {
    return (
      <main className="mx-auto max-w-7xl space-y-6 px-5 py-8 lg:px-8">
        <Skeleton className="h-12 w-80" />
        <Skeleton className="h-[30rem] w-full" />
      </main>
    );
  }
  if (!snapshot || game.isError) {
    return (
      <main className="mx-auto max-w-7xl px-5 py-10 lg:px-8">
        <p className="font-bold text-destructive">게임을 불러올 수 없습니다.</p>
      </main>
    );
  }

  const level = snapshot.structure.levels[snapshot.currentLevelIndex];
  const send = (type: GameCommandInput["type"], amount?: number) =>
    command.mutate({
      type,
      expectedRevision: snapshot.revision,
      ...(amount === undefined ? {} : { amount }),
    });

  return (
    <main className="mx-auto max-w-7xl px-5 py-8 lg:px-8">
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <Link
            aria-label="대시보드로"
            className={buttonVariants({ variant: "outline", size: "icon" })}
            href="/dashboard"
          >
            <ArrowLeft />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-black tracking-[-0.035em]">
                {snapshot.name}
              </h1>
              <Badge>{statusText(snapshot.status)}</Badge>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {snapshot.structure.name} · Revision {snapshot.revision}
            </p>
          </div>
        </div>
        <Link
          className={cn(buttonVariants({ variant: "outline" }), "bg-white")}
          href={`/display/${snapshot.id}`}
          target="_blank"
        >
          <Maximize2 /> TV 화면 열기
        </Link>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.35fr_0.65fr]">
        <section className="overflow-hidden rounded-[2rem] bg-[#0a0e0b] text-white shadow-xl">
          <div className="flex items-center justify-between border-b border-white/[0.07] px-6 py-4">
            <p className="text-xs font-black tracking-[0.18em] text-primary">
              {level?.type === "BREAK"
                ? "BREAK"
                : `LEVEL ${snapshot.currentLevelIndex + 1}`}
            </p>
            <p className="text-xs text-white/38">서버 시간 기준</p>
          </div>
          <div className="px-6 py-10 text-center sm:px-10">
            <p className="font-mono text-[clamp(5rem,15vw,10rem)] font-black leading-none tracking-[-0.08em] tabular-nums">
              {formatClock(remainingMs)}
            </p>
            <div className="mx-auto mt-7 grid max-w-2xl grid-cols-[1fr_auto_1fr] items-center rounded-2xl bg-white/[0.05] px-5 py-5">
              <LevelValue
                label="SMALL"
                value={formatChips(level?.smallBlind ?? null)}
              />
              <span className="h-14 w-px bg-white/10" />
              <LevelValue
                accent
                label="BIG · ANTE"
                value={`${formatChips(level?.bigBlind ?? null)} · ${formatChips(level?.ante ?? null)}`}
              />
            </div>
          </div>
          <div className="grid grid-cols-3 border-t border-white/[0.07]">
            <TimerMetric
              label="남은 플레이어"
              value={`${snapshot.playersRemaining}명`}
            />
            <TimerMetric
              label="엔트리 · 리바이"
              value={`${snapshot.entries} · ${snapshot.rebuys}`}
            />
            <TimerMetric
              label="칩 애버리지"
              value={formatChips(snapshot.chipAverage)}
            />
          </div>
        </section>

        <div className="space-y-5">
          <Card className="border-0 shadow-sm">
            <CardHeader>
              <CardTitle>타이머 컨트롤</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {snapshot.status === "DRAFT" ? (
                <Button
                  className="h-14 w-full text-base font-black"
                  disabled={command.isPending}
                  onClick={() => send("START")}
                >
                  <Play /> 게임 시작
                </Button>
              ) : snapshot.status === "RUNNING" ? (
                <Button
                  className="h-14 w-full text-base font-black"
                  disabled={command.isPending}
                  onClick={() => send("PAUSE")}
                >
                  <Pause /> 일시정지
                </Button>
              ) : snapshot.status === "PAUSED" ? (
                <Button
                  className="h-14 w-full text-base font-black"
                  disabled={command.isPending}
                  onClick={() => send("RESUME")}
                >
                  <Play /> 계속 진행
                </Button>
              ) : null}
              <div className="grid grid-cols-2 gap-2">
                <Button
                  disabled={
                    command.isPending || snapshot.currentLevelIndex === 0
                  }
                  onClick={() => send("PREVIOUS_LEVEL")}
                  variant="outline"
                >
                  <ChevronLeft /> 이전 레벨
                </Button>
                <Button
                  disabled={command.isPending || snapshot.status === "DRAFT"}
                  onClick={() => send("NEXT_LEVEL")}
                  variant="outline"
                >
                  다음 레벨 <ChevronRight />
                </Button>
              </div>
              {command.isPending && (
                <p className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
                  <LoaderCircle className="size-3 animate-spin" /> 모든 화면에
                  반영 중
                </p>
              )}
            </CardContent>
          </Card>

          <Card className="border-0 shadow-sm">
            <CardHeader>
              <CardTitle>플레이어와 칩</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <Button
                  disabled={command.isPending}
                  onClick={() => send("PLAYER_ELIMINATED")}
                  variant="outline"
                >
                  <CircleMinus /> 탈락
                </Button>
                <Button
                  disabled={command.isPending}
                  onClick={() => send("PLAYER_REINSTATED")}
                  variant="outline"
                >
                  <RotateCcw /> 복귀
                </Button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <QuickAction
                  disabled={command.isPending}
                  label="엔트리"
                  onClick={() => send("ADD_ENTRY")}
                  value={snapshot.entries}
                />
                <QuickAction
                  disabled={command.isPending}
                  label="리바이"
                  onClick={() => send("ADD_REBUY")}
                  value={snapshot.rebuys}
                />
                <QuickAction
                  disabled={command.isPending}
                  label="애드온"
                  onClick={() => send("ADD_ADDON")}
                  value={snapshot.addons}
                />
              </div>
              <div className="rounded-xl bg-secondary/50 p-4">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-sm font-semibold">
                    <UsersRound className="size-4" /> 전체 칩
                  </span>
                  <strong className="font-mono">
                    {snapshot.totalChips.toLocaleString("ko-KR")}
                  </strong>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </main>
  );
}

function statusText(status: GameSnapshot["status"]) {
  return {
    DRAFT: "준비",
    RUNNING: "진행 중",
    PAUSED: "일시정지",
    FINISHED: "종료",
    CANCELED: "취소",
  }[status];
}
function LevelValue({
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
      <p className="text-xs font-bold text-white/35">{label}</p>
      <p
        className={`mt-2 font-mono text-3xl font-black sm:text-4xl ${accent ? "text-primary" : ""}`}
      >
        {value}
      </p>
    </div>
  );
}
function TimerMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="border-r border-white/[0.07] px-4 py-4 last:border-r-0">
      <p className="text-[11px] font-semibold text-white/35">{label}</p>
      <p className="mt-1 font-mono text-lg font-black">{value}</p>
    </div>
  );
}
function QuickAction({
  label,
  value,
  disabled,
  onClick,
}: {
  label: string;
  value: number;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      className="rounded-xl border bg-white p-3 text-left transition hover:border-primary disabled:opacity-50"
      disabled={disabled}
      onClick={onClick}
      type="button"
    >
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 flex items-center justify-between font-mono text-lg font-black">
        {value}
        <CirclePlus className="size-4 text-primary-foreground" />
      </p>
    </button>
  );
}
