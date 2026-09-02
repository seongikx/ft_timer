"use client";

import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { GameSnapshot } from "@ft-timer/contracts";

import { apiFetch } from "@/lib/api";
import { synchronizeGameSnapshot } from "@/lib/game-clock";
import { GameDisplayView } from "./game-display-view";

export function LiveDisplay({ gameId }: { gameId: string }) {
  const queryClient = useQueryClient();
  const game = useQuery({
    queryKey: ["game", gameId],
    queryFn: async () =>
      synchronizeGameSnapshot(await apiFetch<GameSnapshot>(`/games/${gameId}`)),
    refetchInterval: 30_000,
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
            로그인 또는 디스플레이 페어링을 확인해 주세요.
          </p>
        </div>
      </main>
    );
  }
  return <GameDisplayView game={game.data} />;
}
