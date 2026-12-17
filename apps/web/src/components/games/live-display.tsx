"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  DisplayGameSnapshot,
  GameRealtimeEvent,
} from "@ft-timer/contracts";

import { ApiError, displayApiFetch } from "@/lib/api";
import {
  synchronizeGameSnapshot,
  type SynchronizedGameSnapshot,
} from "@/lib/game-clock";
import { subscribeLocalGameEvents } from "@/lib/game-realtime";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { GameDisplayView } from "./game-display-view";

type DisplaySnapshot = SynchronizedGameSnapshot<DisplayGameSnapshot>;

function isClientError(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    error.status >= 400 &&
    error.status < 500 &&
    error.status !== 408 &&
    error.status !== 429
  );
}

export function LiveDisplay({
  gameId,
  backgroundImageUrl,
}: {
  gameId: string;
  backgroundImageUrl?: string | null;
}) {
  const queryClient = useQueryClient();
  const [supabase] = useState(() => createSupabaseBrowserClient());
  const [retryTick, setRetryTick] = useState(0);
  const inFlightRef = useRef(false);
  const lastRevisionRef = useRef<number | null>(null);
  const backoffAttemptRef = useRef(0);
  const lastBroadcastAtRef = useRef(0);

  const applySnapshot = useCallback(
    (next: DisplaySnapshot) => {
      void queryClient.cancelQueries({ queryKey: ["display-game", gameId] });
      queryClient.setQueryData<DisplaySnapshot>(
        ["display-game", gameId],
        (old) => (old && old.revision > next.revision ? old : next),
      );
    },
    [gameId, queryClient],
  );

  const game = useQuery({
    queryKey: ["display-game", gameId],
    queryFn: async () => {
      const startedAt = Date.now();
      const snapshot = await displayApiFetch<DisplayGameSnapshot>(
        `/display-games/${gameId}`,
      );
      return synchronizeGameSnapshot(snapshot, startedAt);
    },
    retry: (failureCount, error) => !isClientError(error) && failureCount < 1,
    refetchInterval: (query) =>
      isClientError(query.state.error) ? false : 30_000,
  });

  const reconcile = useMutation({
    mutationFn: async (expectedRevision: number) => {
      const startedAt = Date.now();
      const snapshot = await displayApiFetch<DisplayGameSnapshot>(
        `/display-games/${gameId}/reconcile`,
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
    },
    onError: () => {
      backoffAttemptRef.current = Math.min(backoffAttemptRef.current + 1, 5);
      void queryClient.invalidateQueries({
        queryKey: ["display-game", gameId],
      });
    },
    onSettled: () => {
      inFlightRef.current = false;
      setRetryTick((tick) => tick + 1);
    },
  });
  const { mutate: reconcileMutate } = reconcile;

  const applyBroadcast = useCallback(
    (event: GameRealtimeEvent | null | undefined) => {
      if (!event || event.gameId !== gameId) return;
      const now = Date.now();
      if (now - lastBroadcastAtRef.current < 1_000) return;
      lastBroadcastAtRef.current = now;
      void queryClient.invalidateQueries({
        queryKey: ["display-game", gameId],
      });
    },
    [gameId, queryClient],
  );

  const applyLocalEvent = useCallback(
    (event: GameRealtimeEvent) => {
      if (event.gameId !== gameId) return;
      if (event.snapshot) {
        applySnapshot(synchronizeGameSnapshot(event.snapshot));
      } else {
        void queryClient.invalidateQueries({
          queryKey: ["display-game", gameId],
        });
      }
    },
    [applySnapshot, gameId, queryClient],
  );

  useEffect(() => {
    if (!supabase) return;
    const channel = supabase
      .channel(`game:${gameId}`)
      .on(
        "broadcast",
        { event: "game_state_changed" },
        ({ payload }: { payload: GameRealtimeEvent }) =>
          applyBroadcast(payload),
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          void queryClient.invalidateQueries({
            queryKey: ["display-game", gameId],
          });
        }
      });
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [applyBroadcast, gameId, queryClient, supabase]);

  useEffect(
    () => subscribeLocalGameEvents(gameId, applyLocalEvent),
    [applyLocalEvent, gameId],
  );

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible" && navigator.onLine) {
        void queryClient.invalidateQueries({
          queryKey: ["display-game", gameId],
        });
      }
    };
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [gameId, queryClient]);

  useEffect(() => {
    const snapshot = game.data;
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
        : 100;
    const delay = Math.max(0, remaining) + backoffMs;
    const timeout = window.setTimeout(() => {
      if (inFlightRef.current) return;
      inFlightRef.current = true;
      reconcileMutate(snapshot.revision);
    }, delay);
    return () => window.clearTimeout(timeout);
  }, [game.data, reconcileMutate, retryTick]);

  if (game.isPending) {
    return (
      <main className="grid min-h-screen place-items-center bg-[#070a08] text-sm font-bold text-white/50">
        게임 화면을 연결하는 중…
      </main>
    );
  }
  if (!game.data) {
    return (
      <main className="grid min-h-screen place-items-center bg-[#070a08] p-6 text-center text-white">
        <div>
          <p className="text-xl font-black">게임 화면에 연결하지 못했습니다.</p>
          <p className="mt-2 text-sm text-white/45">
            게임 URL이 올바르고 API 서버가 실행 중인지 확인해 주세요.
          </p>
        </div>
      </main>
    );
  }
  return (
    <GameDisplayView
      backgroundImageUrl={backgroundImageUrl}
      game={game.data}
      isReconnecting={game.isError}
    />
  );
}
