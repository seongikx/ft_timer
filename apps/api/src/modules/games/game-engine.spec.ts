import { describe, expect, it } from "vitest";

import type { BlindLevel } from "@ft-timer/contracts";

import {
  applyGameCommand,
  type GameEngineState,
  reconcileExpiredGame,
} from "./game-engine.js";

const levels: BlindLevel[] = [
  {
    id: "level-1",
    position: 0,
    type: "BLIND",
    durationSeconds: 600,
    smallBlind: 100,
    bigBlind: 200,
    ante: 200,
    label: null,
  },
  {
    id: "level-2",
    position: 1,
    type: "BREAK",
    durationSeconds: 300,
    smallBlind: null,
    bigBlind: null,
    ante: null,
    label: "첫 번째 브레이크",
  },
  {
    id: "level-3",
    position: 2,
    type: "BLIND",
    durationSeconds: 600,
    smallBlind: 200,
    bigBlind: 400,
    ante: 400,
    label: null,
  },
];

const draftState = (): GameEngineState => ({
  status: "DRAFT",
  currentLevelIndex: 0,
  phaseStartedAt: null,
  phaseEndsAt: null,
  pausedRemainingMs: null,
  totalPlayers: 20,
  playersRemaining: 20,
  reservationChipValue: 10_000,
  reservationChipCount: 0,
  rebuyChipValue: 30_000,
  entryChipValue: 20_000,
  entries: 20,
  rebuys: 0,
  addons: 0,
  totalChips: 400_000,
});

describe("game engine", () => {
  it("starts, pauses and resumes from the server clock", () => {
    const startedAt = new Date("2026-09-02T10:00:00.000Z");
    const started = applyGameCommand(
      draftState(),
      levels,
      20_000,
      { type: "START", expectedRevision: 0 },
      startedAt,
    ).state;
    expect(started.phaseEndsAt?.toISOString()).toBe("2026-09-02T10:10:00.000Z");

    const paused = applyGameCommand(
      started,
      levels,
      20_000,
      { type: "PAUSE", expectedRevision: 1 },
      new Date("2026-09-02T10:03:00.000Z"),
    ).state;
    expect(paused.pausedRemainingMs).toBe(420_000);

    const resumed = applyGameCommand(
      paused,
      levels,
      20_000,
      { type: "RESUME", expectedRevision: 2 },
      new Date("2026-09-02T10:05:00.000Z"),
    ).state;
    expect(resumed.phaseEndsAt?.toISOString()).toBe("2026-09-02T10:12:00.000Z");
  });

  it("updates entries, rebuys and the total chip pool", () => {
    const withEntry = applyGameCommand(draftState(), levels, 20_000, {
      type: "ADD_ENTRY",
      expectedRevision: 0,
    }).state;
    const withRebuy = applyGameCommand(withEntry, levels, 20_000, {
      type: "ADD_REBUY",
      expectedRevision: 1,
    }).state;

    expect(withRebuy).toMatchObject({
      entries: 21,
      rebuys: 1,
      playersRemaining: 22,
      totalChips: 450_000,
    });
  });

  it("adjusts the timer and explicit operating metrics", () => {
    const now = new Date("2026-09-02T10:00:00.000Z");
    const running: GameEngineState = {
      ...draftState(),
      status: "RUNNING",
      phaseStartedAt: now,
      phaseEndsAt: new Date("2026-09-02T10:10:00.000Z"),
    };
    const adjusted = applyGameCommand(
      running,
      levels,
      20_000,
      { type: "ADJUST_TIME", expectedRevision: 1, amount: 60 },
      now,
    );
    expect(adjusted.state.phaseEndsAt?.toISOString()).toBe(
      "2026-09-02T10:11:00.000Z",
    );
    expect(adjusted.eventType).toBe("TIMER_ADJUSTED");

    const metric = applyGameCommand(adjusted.state, levels, 20_000, {
      type: "SET_METRIC",
      expectedRevision: 2,
      metric: "reservationChipCount",
      value: 4,
    });
    expect(metric.state.reservationChipCount).toBe(4);
    expect(metric.eventType).toBe("GAME_METRIC_UPDATED");
  });

  it("catches up across more than one expired phase", () => {
    const running: GameEngineState = {
      ...draftState(),
      status: "RUNNING",
      phaseStartedAt: new Date("2026-09-02T10:00:00.000Z"),
      phaseEndsAt: new Date("2026-09-02T10:10:00.000Z"),
    };

    const reconciled = reconcileExpiredGame(
      running,
      levels,
      new Date("2026-09-02T10:16:00.000Z"),
    );
    expect(reconciled?.state.currentLevelIndex).toBe(2);
    expect(reconciled?.state.phaseEndsAt?.toISOString()).toBe(
      "2026-09-02T10:25:00.000Z",
    );
    expect(reconciled?.payload).toEqual({ advancedLevels: 2 });
  });
});
