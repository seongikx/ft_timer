"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Copy,
  Flag,
  ImageIcon,
  LoaderCircle,
  Maximize2,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
} from "lucide-react";
import { toast } from "sonner";
import type {
  GameCommandInput,
  GameMetric,
  GameSnapshot,
} from "@ft-timer/contracts";

import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { apiFetch } from "@/lib/api";
import {
  synchronizeGameSnapshot,
  type SynchronizedGameSnapshot,
} from "@/lib/game-clock";
import { formatChips, formatClock } from "@/lib/game-format";
import { publishLocalGameEvent } from "@/lib/game-realtime";
import { cn } from "@/lib/utils";

export function GameController({ gameId }: { gameId: string }) {
  const queryClient = useQueryClient();
  const [now, setNow] = useState(() => Date.now());
  const [resetNonce, setResetNonce] = useState(0);
  const [retryTick, setRetryTick] = useState(0);
  const [backgroundUrl, setBackgroundUrl] = useState(() =>
    typeof window === "undefined"
      ? ""
      : (window.localStorage.getItem(`ft-blind:display-background:${gameId}`) ??
        ""),
  );
  const inFlightRef = useRef(false);
  const lastRevisionRef = useRef<number | null>(null);
  const backoffAttemptRef = useRef(0);

  const applySnapshot = useCallback(
    (next: SynchronizedGameSnapshot) => {
      void queryClient.cancelQueries({ queryKey: ["game", gameId] });
      queryClient.setQueryData<SynchronizedGameSnapshot>(
        ["game", gameId],
        (old) => (old && old.revision > next.revision ? old : next),
      );
    },
    [gameId, queryClient],
  );

  const game = useQuery({
    queryKey: ["game", gameId],
    queryFn: async () => {
      const startedAt = Date.now();
      const snapshot = await apiFetch<GameSnapshot>(`/games/${gameId}`);
      return synchronizeGameSnapshot(snapshot, startedAt);
    },
    refetchInterval: 15_000,
  });
  const command = useMutation({
    mutationFn: async (input: GameCommandInput) => {
      const startedAt = Date.now();
      const snapshot = await apiFetch<GameSnapshot>(
        `/games/${gameId}/commands`,
        {
          method: "POST",
          body: JSON.stringify(input),
        },
      );
      return synchronizeGameSnapshot(snapshot, startedAt);
    },
    onSuccess: (snapshot, input) => {
      applySnapshot(snapshot);
      publishLocalGameEvent({
        gameId,
        revision: snapshot.revision,
        type: input.type,
        serverNow: snapshot.serverNow,
        snapshot,
      });
      void queryClient.invalidateQueries({
        queryKey: ["games", snapshot.organizationId],
      });
    },
    onError: (error: Error) => {
      setResetNonce((nonce) => nonce + 1);
      toast.error(error.message);
      void queryClient.invalidateQueries({ queryKey: ["game", gameId] });
    },
  });
  const reconcile = useMutation({
    mutationFn: async (expectedRevision: number) => {
      const startedAt = Date.now();
      const snapshot = await apiFetch<GameSnapshot>(
        `/games/${gameId}/reconcile`,
        {
          method: "POST",
          body: JSON.stringify({ expectedRevision }),
        },
      );
      return synchronizeGameSnapshot(snapshot, startedAt);
    },
    onSuccess: (snapshot) => {
      const previousRevision = lastRevisionRef.current;
      applySnapshot(snapshot);
      if (previousRevision !== null && snapshot.revision <= previousRevision) {
        backoffAttemptRef.current = Math.min(backoffAttemptRef.current + 1, 5);
      } else {
        backoffAttemptRef.current = 0;
      }
      if (previousRevision === null || snapshot.revision !== previousRevision) {
        publishLocalGameEvent({
          gameId,
          revision: snapshot.revision,
          type: "RECONCILED",
          serverNow: snapshot.serverNow,
          snapshot,
        });
      }
    },
    onError: () => {
      backoffAttemptRef.current = Math.min(backoffAttemptRef.current + 1, 5);
      void queryClient.invalidateQueries({ queryKey: ["game", gameId] });
    },
    onSettled: () => {
      inFlightRef.current = false;
      setRetryTick((tick) => tick + 1);
    },
  });
  const { mutate: reconcileMutate } = reconcile;

  const snapshot = game.data;
  const isEnded =
    snapshot?.status === "FINISHED" || snapshot?.status === "CANCELED";

  useEffect(() => {
    if (snapshot?.status !== "RUNNING") return;
    const interval = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(interval);
  }, [snapshot?.status]);

  const effectiveNow = snapshot
    ? Math.max(now, Date.parse(snapshot.serverNow) - snapshot.clockOffsetMs)
    : now;
  const remainingMs = isEnded
    ? 0
    : snapshot?.phaseEndsAt
      ? Date.parse(snapshot.phaseEndsAt) -
        (effectiveNow + snapshot.clockOffsetMs)
      : (snapshot?.pausedRemainingMs ??
        (snapshot?.structure.levels[snapshot.currentLevelIndex]
          ?.durationSeconds ?? 0) * 1_000);

  useEffect(() => {
    if (snapshot?.status !== "RUNNING" || !snapshot.phaseEndsAt) return;
    if (inFlightRef.current) return;

    if (lastRevisionRef.current !== snapshot.revision) {
      lastRevisionRef.current = snapshot.revision;
      backoffAttemptRef.current = 0;
    }

    const remaining =
      Date.parse(snapshot.phaseEndsAt) - (Date.now() + snapshot.clockOffsetMs);
    const backoffMs =
      backoffAttemptRef.current > 0
        ? Math.min(30_000, 1_000 * 2 ** (backoffAttemptRef.current - 1))
        : 0;
    const delay = Math.max(0, remaining) + backoffMs;
    const timeout = window.setTimeout(() => {
      if (inFlightRef.current) return;
      inFlightRef.current = true;
      reconcileMutate(snapshot.revision);
    }, delay);
    return () => window.clearTimeout(timeout);
  }, [reconcileMutate, retryTick, snapshot]);

  if (game.isPending) {
    return (
      <main className="mx-auto max-w-[96rem] space-y-6 px-5 py-8 lg:px-8">
        <Skeleton className="h-12 w-80" />
        <Skeleton className="h-[36rem] w-full" />
      </main>
    );
  }
  if (!snapshot) {
    return (
      <main className="mx-auto max-w-[96rem] px-5 py-10 lg:px-8">
        <p className="font-bold text-destructive">게임을 불러올 수 없습니다.</p>
      </main>
    );
  }

  const level = snapshot.structure.levels[snapshot.currentLevelIndex];
  const nextLevel = snapshot.structure.levels[snapshot.currentLevelIndex + 1];
  const isLastLevel =
    snapshot.currentLevelIndex >= snapshot.structure.levels.length - 1;
  const isRunningOrPaused =
    snapshot.status === "RUNNING" || snapshot.status === "PAUSED";
  const busy = command.isPending || reconcile.isPending;
  const send = (type: GameCommandInput["type"], amount?: number) =>
    command.mutate({
      type,
      expectedRevision: snapshot.revision,
      ...(amount === undefined ? {} : { amount }),
    });
  const setMetric = (metric: GameMetric, value: number) =>
    command.mutate({
      type: "SET_METRIC",
      expectedRevision: snapshot.revision,
      metric,
      value,
    });
  const validBackgroundUrl = normalizeBackgroundUrl(backgroundUrl);
  const displayPath = `/display/${snapshot.id}${
    validBackgroundUrl
      ? `?background=${encodeURIComponent(validBackgroundUrl)}`
      : ""
  }`;

  return (
    <main className="mx-auto max-w-[96rem] px-5 py-7 lg:px-8">
      {game.isError && (
        <div className="mb-4 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900">
          일시적으로 서버와 연결이 끊어졌습니다. 재연결을 시도하는 중입니다.
        </div>
      )}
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
        <div className="flex flex-wrap gap-2">
          <Button
            onClick={() => {
              const fullUrl = `${window.location.origin}${displayPath}`;
              if (!navigator.clipboard?.writeText) {
                toast.error("이 환경에서는 자동 복사를 지원하지 않습니다.");
                return;
              }
              void navigator.clipboard.writeText(fullUrl).then(
                () => toast.success("Display URL을 복사했습니다."),
                () =>
                  toast.error(
                    "클립보드 복사에 실패했습니다. 링크를 직접 복사해 주세요.",
                  ),
              );
            }}
            type="button"
            variant="outline"
          >
            <Copy /> Display URL 복사
          </Button>
          <Link
            className={cn(buttonVariants({ variant: "outline" }), "bg-white")}
            href={displayPath}
            target="_blank"
          >
            <Maximize2 /> Display 열기
          </Link>
        </div>
      </div>

      <Card className="mb-6 border-0 shadow-sm">
        <CardContent className="flex flex-col gap-4 py-4 lg:flex-row lg:items-end">
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/15">
              <ImageIcon className="size-5 text-primary-foreground" />
            </span>
            <div className="min-w-0 flex-1 space-y-2">
              <Label htmlFor="display-background-url">
                Display 배경 이미지 URL
              </Label>
              <Input
                aria-invalid={Boolean(backgroundUrl && !validBackgroundUrl)}
                id="display-background-url"
                onBlur={() => {
                  if (!backgroundUrl.trim()) {
                    window.localStorage.removeItem(
                      `ft-blind:display-background:${gameId}`,
                    );
                    return;
                  }
                  if (!validBackgroundUrl) {
                    toast.error("http 또는 https 이미지 URL을 입력해 주세요.");
                    return;
                  }
                  window.localStorage.setItem(
                    `ft-blind:display-background:${gameId}`,
                    validBackgroundUrl,
                  );
                }}
                onChange={(event) => setBackgroundUrl(event.target.value)}
                placeholder="https://example.com/tournament-background.jpg"
                type="url"
                value={backgroundUrl}
              />
              <p className="text-xs text-muted-foreground">
                URL을 넣으면 복사·열기 링크에 배경이 포함됩니다. 이미지 위에는
                자동으로 어두운 오버레이가 적용됩니다.
              </p>
            </div>
          </div>
          <Button
            disabled={!backgroundUrl}
            onClick={() => {
              setBackgroundUrl("");
              window.localStorage.removeItem(
                `ft-blind:display-background:${gameId}`,
              );
            }}
            type="button"
            variant="outline"
          >
            <RotateCcw /> 기본 배경
          </Button>
        </CardContent>
      </Card>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.05fr)_minmax(34rem,0.95fr)]">
        <div className="space-y-5">
          <section className="overflow-hidden rounded-[2rem] bg-[#0a0e0b] text-white shadow-xl">
            <div className="flex items-center justify-between border-b border-white/[0.07] px-6 py-4">
              <div>
                <p className="text-xs font-black tracking-[0.18em] text-primary">
                  {level?.type === "BREAK"
                    ? "BREAK"
                    : `LEVEL ${blindLevelNumber(snapshot)}`}
                </p>
                <p className="mt-1 text-sm text-white/42">
                  {level?.type === "BREAK"
                    ? (level.label ?? "휴식")
                    : `${formatChips(level?.smallBlind ?? null)} / ${formatChips(level?.bigBlind ?? null)} / ${formatChips(level?.ante ?? null)}`}
                </p>
              </div>
              <p className="text-xs text-white/38">서버 timestamp 기준</p>
            </div>
            <div className="px-6 py-9 text-center sm:px-10">
              <p className="font-mono text-[clamp(5rem,14vw,10rem)] font-black leading-none tracking-[-0.08em] tabular-nums">
                {formatClock(remainingMs)}
              </p>
              <div className="mx-auto mt-7 grid max-w-2xl grid-cols-[1fr_auto_1fr] items-center rounded-2xl bg-white/[0.05] px-5 py-5">
                <LevelValue
                  label="SMALL BLIND"
                  value={formatChips(level?.smallBlind ?? null)}
                />
                <span className="h-14 w-px bg-white/10" />
                <LevelValue
                  accent
                  label="BIG BLIND · ANTE"
                  value={`${formatChips(level?.bigBlind ?? null)} · ${formatChips(level?.ante ?? null)}`}
                />
              </div>
              <p className="mt-4 text-sm text-white/38">
                다음{" "}
                {nextLevel?.type === "BREAK"
                  ? "휴식"
                  : `${formatChips(nextLevel?.smallBlind ?? null)} / ${formatChips(nextLevel?.bigBlind ?? null)} / ${formatChips(nextLevel?.ante ?? null)}`}
              </p>
            </div>
          </section>

          <Card className="border-0 shadow-sm">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Clock3 className="size-5" /> 타이머와 레벨
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Button
                  aria-label="1분 감소"
                  disabled={busy || snapshot.status === "DRAFT" || isEnded}
                  onClick={() => send("ADJUST_TIME", -60)}
                  type="button"
                  variant="outline"
                >
                  <Minus /> 1분
                </Button>
                <Button
                  aria-label="1분 증가"
                  disabled={busy || snapshot.status === "DRAFT" || isEnded}
                  onClick={() => send("ADJUST_TIME", 60)}
                  type="button"
                  variant="outline"
                >
                  <Plus /> 1분
                </Button>
                <Button
                  disabled={
                    busy ||
                    snapshot.status === "DRAFT" ||
                    isEnded ||
                    snapshot.currentLevelIndex === 0
                  }
                  onClick={() => send("PREVIOUS_LEVEL")}
                  type="button"
                  variant="outline"
                >
                  <ChevronLeft /> 이전 레벨
                </Button>
                <Button
                  disabled={
                    busy ||
                    snapshot.status === "DRAFT" ||
                    isEnded ||
                    isLastLevel
                  }
                  onClick={() => send("NEXT_LEVEL")}
                  type="button"
                  variant="outline"
                >
                  다음 레벨 <ChevronRight />
                </Button>
              </div>
              {snapshot.status === "DRAFT" ? (
                <Button
                  className="h-12 w-full font-black"
                  disabled={busy}
                  onClick={() => send("START")}
                  type="button"
                >
                  <Play /> 게임 시작
                </Button>
              ) : snapshot.status === "RUNNING" ? (
                <Button
                  className="h-12 w-full font-black"
                  disabled={busy}
                  onClick={() => send("PAUSE")}
                  type="button"
                >
                  <Pause /> 일시정지
                </Button>
              ) : snapshot.status === "PAUSED" ? (
                <Button
                  className="h-12 w-full font-black"
                  disabled={busy || (isLastLevel && remainingMs <= 0)}
                  onClick={() => send("RESUME")}
                  type="button"
                >
                  <Play /> 계속 진행
                </Button>
              ) : (
                <p className="rounded-xl bg-secondary/60 py-3 text-center text-sm font-bold text-muted-foreground">
                  종료된 게임입니다.
                </p>
              )}
              {isRunningOrPaused && (
                <Button
                  className="w-full text-destructive hover:text-destructive"
                  disabled={busy}
                  onClick={() => {
                    if (
                      window.confirm(
                        "게임을 종료할까요? 종료된 게임은 다시 시작할 수 없습니다.",
                      )
                    ) {
                      send("FINISH");
                    }
                  }}
                  type="button"
                  variant="outline"
                >
                  <Flag /> 게임 종료
                </Button>
              )}
              {busy && (
                <p className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
                  <LoaderCircle className="size-3 animate-spin" /> 상태 저장 중
                </p>
              )}
            </CardContent>
          </Card>
        </div>

        <Card className="border-0 shadow-sm">
          <CardHeader>
            <CardTitle>게임 운영 수치</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 sm:grid-cols-2">
              <MetricControl
                disabled={busy || isEnded}
                label="예약칩 밸류"
                onCommit={(value) => setMetric("reservationChipValue", value)}
                resetNonce={resetNonce}
                step={1_000}
                value={snapshot.reservationChipValue}
              />
              <MetricControl
                disabled={busy || isEnded}
                label="예약칩 횟수"
                onCommit={(value) => setMetric("reservationChipCount", value)}
                resetNonce={resetNonce}
                value={snapshot.reservationChipCount}
              />
              <MetricControl
                disabled={busy || isEnded}
                label="리바이 밸류"
                min={1}
                onCommit={(value) => setMetric("rebuyChipValue", value)}
                resetNonce={resetNonce}
                step={1_000}
                value={snapshot.rebuyChipValue}
              />
              <MetricControl
                disabled={busy || isEnded}
                label="리바이 횟수"
                onCommit={(value) => setMetric("rebuys", value)}
                onIncrement={() => send("ADD_REBUY")}
                resetNonce={resetNonce}
                value={snapshot.rebuys}
              />
              <MetricControl
                disabled={busy || isEnded}
                label="참가칩 밸류"
                min={1}
                onCommit={(value) => setMetric("entryChipValue", value)}
                resetNonce={resetNonce}
                step={1_000}
                value={snapshot.entryChipValue}
              />
              <MetricControl
                disabled={busy || isEnded}
                label="총 인원"
                min={1}
                onCommit={(value) => setMetric("totalPlayers", value)}
                resetNonce={resetNonce}
                value={snapshot.totalPlayers}
              />
              <MetricControl
                disabled={busy || isEnded}
                label="현재 남은 인원"
                min={isRunningOrPaused ? 1 : 0}
                onCommit={(value) => setMetric("playersRemaining", value)}
                onDecrement={
                  isRunningOrPaused
                    ? () => send("PLAYER_ELIMINATED")
                    : undefined
                }
                onIncrement={
                  isRunningOrPaused
                    ? () => send("PLAYER_REINSTATED")
                    : undefined
                }
                resetNonce={resetNonce}
                value={snapshot.playersRemaining}
              />
              <MetricControl
                disabled={busy || isEnded}
                label="엔트리"
                onCommit={(value) => setMetric("entries", value)}
                onIncrement={() => send("ADD_ENTRY")}
                resetNonce={resetNonce}
                value={snapshot.entries}
              />
              <MetricControl
                disabled={busy || isEnded}
                label="애드온"
                onCommit={(value) => setMetric("addons", value)}
                onIncrement={() => send("ADD_ADDON")}
                resetNonce={resetNonce}
                value={snapshot.addons}
              />
              <MetricControl
                disabled={busy || isEnded}
                label="전체 칩"
                onCommit={(value) => setMetric("totalChips", value)}
                resetNonce={resetNonce}
                step={1_000}
                value={snapshot.totalChips}
              />
            </div>
            <div className="mt-4 flex items-center justify-between rounded-2xl bg-[#0a0e0b] px-5 py-4 text-white">
              <span className="text-sm font-bold text-white/50">
                칩 애버리지
              </span>
              <strong className="font-mono text-2xl font-black text-primary">
                {formatChips(snapshot.chipAverage)}
              </strong>
            </div>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}

function normalizeBackgroundUrl(value: string): string | null {
  if (!value || value.length > 2_048) return null;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:"
      ? url.toString()
      : null;
  } catch {
    return null;
  }
}

function MetricControl({
  label,
  value,
  min = 0,
  step = 1,
  disabled,
  resetNonce = 0,
  onCommit,
  onIncrement,
  onDecrement,
}: {
  label: string;
  value: number;
  min?: number;
  step?: number;
  disabled: boolean;
  resetNonce?: number;
  onCommit: (value: number) => void;
  onIncrement?: () => void;
  onDecrement?: () => void;
}) {
  const [draft, setDraft] = useState(String(value));
  const [previousValue, setPreviousValue] = useState(value);
  const [previousResetNonce, setPreviousResetNonce] = useState(resetNonce);
  if (value !== previousValue || resetNonce !== previousResetNonce) {
    setPreviousValue(value);
    setPreviousResetNonce(resetNonce);
    setDraft(String(value));
  }
  const commit = (next: number) => {
    const normalized = Math.max(min, Math.round(next));
    setDraft(String(normalized));
    if (normalized !== value) onCommit(normalized);
  };

  return (
    <div className="rounded-2xl border bg-secondary/20 p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-muted-foreground">{label}</span>
        <span className="font-mono text-xs font-bold">
          {value.toLocaleString("ko-KR")}
        </span>
      </div>
      <div className="grid grid-cols-[2rem_1fr_2rem] gap-1">
        <Button
          aria-label={`${label} 감소`}
          disabled={disabled || value <= min}
          onClick={() => (onDecrement ? onDecrement() : commit(value - step))}
          size="icon"
          type="button"
          variant="outline"
        >
          <Minus />
        </Button>
        <Input
          aria-label={label}
          className="text-center font-mono font-bold"
          disabled={disabled}
          min={min}
          onBlur={() => {
            if (!draft.trim()) {
              setDraft(String(value));
              return;
            }
            const parsed = Number(draft);
            if (!Number.isFinite(parsed)) {
              setDraft(String(value));
              return;
            }
            commit(parsed);
          }}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
          }}
          step={step}
          type="number"
          value={draft}
        />
        <Button
          aria-label={`${label} 증가`}
          disabled={disabled}
          onClick={() => (onIncrement ? onIncrement() : commit(value + step))}
          size="icon"
          type="button"
          variant="outline"
        >
          <Plus />
        </Button>
      </div>
    </div>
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

function blindLevelNumber(snapshot: GameSnapshot): number {
  return snapshot.structure.levels
    .slice(0, snapshot.currentLevelIndex + 1)
    .filter((level) => level.type === "BLIND").length;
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
