"use client";

import { useState } from "react";
import type { GameSnapshot } from "@ft-timer/contracts";

import { GameDisplayView } from "@/components/games/game-display-view";

export default function DemoDisplayPage() {
  const [game] = useState<GameSnapshot>(() => ({
    id: "demo",
    organizationId: "demo",
    name: "FT MAIN EVENT",
    status: "RUNNING",
    revision: 7,
    currentLevelIndex: 1,
    phaseStartedAt: new Date().toISOString(),
    phaseEndsAt: new Date(Date.now() + 8 * 60_000 + 42_000).toISOString(),
    pausedRemainingMs: null,
    totalPlayers: 54,
    playersRemaining: 36,
    reservationChipValue: 10_000,
    reservationChipCount: 3,
    rebuyChipValue: 20_000,
    entryChipValue: 20_000,
    entries: 54,
    rebuys: 12,
    addons: 0,
    totalChips: 1_320_000,
    chipAverage: 36_666,
    serverNow: new Date().toISOString(),
    structure: {
      id: "demo-structure",
      organizationId: "demo",
      name: "15분 스탠다드",
      startingStack: 20_000,
      levels: [
        {
          id: "l1",
          position: 0,
          type: "BLIND",
          durationSeconds: 900,
          smallBlind: 1_000,
          bigBlind: 2_000,
          ante: 2_000,
          label: null,
        },
        {
          id: "l2",
          position: 1,
          type: "BLIND",
          durationSeconds: 900,
          smallBlind: 2_000,
          bigBlind: 4_000,
          ante: 4_000,
          label: null,
        },
        {
          id: "l3",
          position: 2,
          type: "BREAK",
          durationSeconds: 600,
          smallBlind: null,
          bigBlind: null,
          ante: null,
          label: "브레이크",
        },
      ],
    },
  }));
  return <GameDisplayView game={game} />;
}
