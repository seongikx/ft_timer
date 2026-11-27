"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Copy,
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
import { synchronizeGameSnapshot } from "@/lib/game-clock";
import { formatChips, formatClock } from "@/lib/game-format";
import { publishLocalGameEvent } from "@/lib/game-realtime";
import { cn } from "@/lib/utils";

export function GameController({ gameId }: { gameId: string }) {
  const queryClient = useQueryClient();
  const [now, setNow] = useState(() => Date.now());
  const [backgroundUrl, setBackgroundUrl] = useState(() =>
    typeof window === "undefined"
      ? ""
      : (window.localStorage.getItem(`ft-blind:display-background:${gameId}`) ??
        ""),
  );
  const reconciledRevision = useRef<number | null>(null);
  const game = useQuery({
    queryKey: ["game", gameId],
    queryFn: () =>
      apiFetch<GameSnapshot>(`/games/${gameId}`).then(synchronizeGameSnapshot),
    refetchInterval: 15_000,
  });
  const command = useMutation({
    mutationFn: (input: GameCommandInput) =>
      apiFetch<GameSnapshot>(`/games/${gameId}/commands`, {
        method: "POST",
        body: JSON.stringify(input),
      }).then(synchronizeGameSnapshot),
    onSuccess: (snapshot, input) => {
      queryClient.setQueryData(["game", gameId], snapshot);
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
      <main className="mx-auto max-w-[96rem] space-y-6 px-5 py-8 lg:px-8">
        <Skeleton className="h-12 w-80" />
        <Skeleton className="h-[36rem] w-full" />
      </main>
    );
  }
  if (!snapshot || game.isError) {
    return (
      <main className="mx-auto max-w-[96rem] px-5 py-10 lg:px-8">
        <p className="font-bold text-destructive">게임을 불러올 수 없습니다.</p>
      </main>
    );
  }

  const level = snapshot.structure.levels[snapshot.currentLevelIndex];
  const nextLevel = snapshot.structure.levels[snapshot.currentLevelIndex + 1];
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
              void navigator.clipboard.writeText(
                `${window.location.origin}${displayPath}`,
              );
              toast.success("Display URL을 복사했습니다.");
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
                  if (backgroundUrl && !validBackgroundUrl) {
                    toast.error("http 또는 https 이미지 URL을 입력해 주세요.");
                    return;
                  }
                  if (validBackgroundUrl) {
                    window.localStorage.setItem(
                      `ft-blind:display-background:${gameId}`,
                      validBackgroundUrl,
                    );
                  }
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
                  disabled={busy || snapshot.status === "DRAFT"}
                  onClick={() => send("ADJUST_TIME", -60)}
                  type="button"
                  variant="outline"
                >
                  <Minus /> 1분
                </Button>
                <Button
                  disabled={busy || snapshot.status === "DRAFT"}
                  onClick={() => send("ADJUST_TIME", 60)}
                  type="button"
                  variant="outline"
                >
                  <Plus /> 1분
                </Button>
                <Button
                  disabled={busy || snapshot.currentLevelIndex === 0}
                  onClick={() => send("PREVIOUS_LEVEL")}
                  type="button"
                  variant="outline"
                >
                  <ChevronLeft /> 이전 레벨
                </Button>
                <Button
                  disabled={busy || snapshot.status === "DRAFT"}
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
                  disabled={busy}
                  onClick={() => send("RESUME")}
                  type="button"
                >
                  <Play /> 계속 진행
                </Button>
              ) : null}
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
                disabled={busy}
                label="예약칩 밸류"
                onCommit={(value) => setMetric("reservationChipValue", value)}
                step={1_000}
                value={snapshot.reservationChipValue}
              />
              <MetricControl
                disabled={busy}
                label="예약칩 횟수"
                onCommit={(value) => setMetric("reservationChipCount", value)}
                value={snapshot.reservationChipCount}
              />
              <MetricControl
                disabled={busy}
                label="리바이 밸류"
                onCommit={(value) => setMetric("rebuyChipValue", value)}
                step={1_000}
                value={snapshot.rebuyChipValue}
              />
              <MetricControl
                disabled={busy}
                label="리바이 횟수"
                onCommit={(value) => setMetric("rebuys", value)}
                value={snapshot.rebuys}
              />
              <MetricControl
                disabled={busy}
                label="참가칩 밸류"
                onCommit={(value) => setMetric("entryChipValue", value)}
                step={1_000}
                value={snapshot.entryChipValue}
              />
              <MetricControl
                disabled={busy}
                label="총 인원"
                onCommit={(value) => setMetric("totalPlayers", value)}
                value={snapshot.totalPlayers}
              />
              <MetricControl
                disabled={busy}
                label="현재 남은 인원"
                onCommit={(value) => setMetric("playersRemaining", value)}
                value={snapshot.playersRemaining}
              />
              <MetricControl
                disabled={busy}
                label="엔트리"
                onCommit={(value) => setMetric("entries", value)}
                value={snapshot.entries}
              />
              <MetricControl
                disabled={busy}
                label="애드온"
                onCommit={(value) => setMetric("addons", value)}
                value={snapshot.addons}
              />
              <MetricControl
                disabled={busy}
                label="전체 칩"
                onCommit={(value) => setMetric("totalChips", value)}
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
  step = 1,
  disabled,
  onCommit,
}: {
  label: string;
  value: number;
  step?: number;
  disabled: boolean;
  onCommit: (value: number) => void;
}) {
  const [draft, setDraft] = useState(String(value));
  const [previousValue, setPreviousValue] = useState(value);
  if (value !== previousValue) {
    setPreviousValue(value);
    setDraft(String(value));
  }
  const commit = (next: number) => {
    const normalized = Math.max(0, Math.round(next));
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
          disabled={disabled || value === 0}
          onClick={() => commit(value - step)}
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
          min={0}
          onBlur={() => commit(Number(draft) || 0)}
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
          onClick={() => commit(value + step)}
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
