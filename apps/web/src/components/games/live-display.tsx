"use client";

import { useCallback, useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { GameRealtimeEvent, GameSnapshot } from "@ft-timer/contracts";

import { displayApiFetch } from "@/lib/api";
import { synchronizeGameSnapshot } from "@/lib/game-clock";
import { subscribeLocalGameEvents } from "@/lib/game-realtime";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { GameDisplayView } from "./game-display-view";

export function LiveDisplay({
  gameId,
  backgroundImageUrl,
}: {
  gameId: string;
  backgroundImageUrl?: string | null;
}) {
  const queryClient = useQueryClient();
  const [supabase] = useState(() => createSupabaseBrowserClient());
  const game = useQuery({
    queryKey: ["game", gameId],
    queryFn: () =>
      displayApiFetch<GameSnapshot>(`/display-games/${gameId}`).then(
        synchronizeGameSnapshot,
      ),
    refetchInterval: 30_000,
  });
  const reconcile = useMutation({
    mutationFn: (expectedRevision: number) =>
      displayApiFetch<GameSnapshot>(`/display-games/${gameId}/reconcile`, {
        method: "POST",
        body: JSON.stringify({ expectedRevision }),
      }).then(synchronizeGameSnapshot),
    onSuccess: (snapshot) =>
      queryClient.setQueryData(["game", gameId], snapshot),
    onError: () =>
      void queryClient.invalidateQueries({ queryKey: ["game", gameId] }),
  });

  const applyEvent = useCallback(
    (event: GameRealtimeEvent) => {
      if (event.snapshot) {
        queryClient.setQueryData(
          ["game", gameId],
          synchronizeGameSnapshot(event.snapshot),
        );
      } else {
        void queryClient.invalidateQueries({ queryKey: ["game", gameId] });
      }
    },
    [gameId, queryClient],
  );

  useEffect(() => {
    if (!supabase) return;
    const channel = supabase
      .channel(`game:${gameId}`)
      .on(
        "broadcast",
        { event: "game_state_changed" },
        ({ payload }: { payload: GameRealtimeEvent }) => applyEvent(payload),
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          void queryClient.invalidateQueries({ queryKey: ["game", gameId] });
        }
      });
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [applyEvent, gameId, queryClient, supabase]);

  useEffect(
    () => subscribeLocalGameEvents(gameId, applyEvent),
    [applyEvent, gameId],
  );

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible" && navigator.onLine) {
        void queryClient.invalidateQueries({ queryKey: ["game", gameId] });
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
    const delay = Math.max(
      0,
      Date.parse(snapshot.phaseEndsAt) - (Date.now() + snapshot.clockOffsetMs),
    );
    const timeout = window.setTimeout(
      () => reconcile.mutate(snapshot.revision),
      delay + 100,
    );
    return () => window.clearTimeout(timeout);
  }, [game.data, reconcile]);

  if (game.isPending) {
    return (
      <main className="grid min-h-screen place-items-center bg-[#070a08] text-sm font-bold text-white/50">
        게임 화면을 연결하는 중…
      </main>
    );
  }
  if (!game.data || game.isError) {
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
    <GameDisplayView backgroundImageUrl={backgroundImageUrl} game={game.data} />
  );
}
