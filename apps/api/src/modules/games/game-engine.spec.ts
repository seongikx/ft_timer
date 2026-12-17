import { describe, expect, it } from "vitest";

import type { BlindLevel } from "@ft-timer/contracts";

import {
  applyGameCommand,
  type GameEngineState,
  planGameCommandTransitions,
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

  it("pauses at 00:00 when the last level expires instead of auto-finishing", () => {
    const runningLast: GameEngineState = {
      ...draftState(),
      status: "RUNNING",
      currentLevelIndex: levels.length - 1,
      phaseStartedAt: new Date("2026-09-02T10:20:00.000Z"),
      phaseEndsAt: new Date("2026-09-02T10:30:00.000Z"),
    };

    const reconciled = reconcileExpiredGame(
      runningLast,
      levels,
      new Date("2026-09-02T10:31:00.000Z"),
    );
    expect(reconciled?.state.status).toBe("PAUSED");
    expect(reconciled?.state.pausedRemainingMs).toBe(0);
    expect(reconciled?.eventType).toBe("LAST_LEVEL_EXPIRED");

    const extended = applyGameCommand(
      reconciled!.state,
      levels,
      20_000,
      { type: "ADJUST_TIME", expectedRevision: 1, amount: 300 },
      new Date("2026-09-02T10:31:10.000Z"),
    );
    expect(extended.state.pausedRemainingMs).toBe(300_000);
    const finished = applyGameCommand(extended.state, levels, 20_000, {
      type: "FINISH",
      expectedRevision: 2,
    });
    expect(finished.state.status).toBe("FINISHED");
  });

  it("rejects NEXT_LEVEL past the last level and enforces player/time bounds", () => {
    const runningLast: GameEngineState = {
      ...draftState(),
      status: "RUNNING",
      currentLevelIndex: levels.length - 1,
      phaseStartedAt: new Date("2026-09-02T10:20:00.000Z"),
      phaseEndsAt: new Date("2026-09-02T10:30:00.000Z"),
    };

    expect(() =>
      applyGameCommand(runningLast, levels, 20_000, {
        type: "NEXT_LEVEL",
        expectedRevision: 0,
      }),
    ).toThrow();

    const withRebuy = applyGameCommand(draftState(), levels, 20_000, {
      type: "ADD_REBUY",
      expectedRevision: 0,
    }).state;
    expect(withRebuy.totalPlayers).toBeGreaterThanOrEqual(
      withRebuy.playersRemaining,
    );

    expect(() =>
      applyGameCommand(runningLast, levels, 20_000, {
        type: "SET_METRIC",
        expectedRevision: 0,
        metric: "playersRemaining",
        value: 0,
      }),
    ).toThrow();

    expect(() =>
      applyGameCommand(runningLast, levels, 20_000, {
        type: "ADJUST_TIME",
        expectedRevision: 0,
        amount: 100_000,
      }),
    ).toThrow();
  });

  it("plans pre-command reconciliation without double-advancing navigation or time adjustments", () => {
    const expiredLevel0: GameEngineState = {
      ...draftState(),
      status: "RUNNING",
      currentLevelIndex: 0,
      phaseStartedAt: new Date("2026-09-02T10:00:00.000Z"),
      phaseEndsAt: new Date("2026-09-02T10:10:00.000Z"),
    };
    const justExpired = new Date("2026-09-02T10:10:00.080Z");

    const next = planGameCommandTransitions(
      expiredLevel0,
      levels,
      20_000,
      { type: "NEXT_LEVEL", expectedRevision: 1 },
      justExpired,
    );
    expect(next).toHaveLength(1);
    expect(next[0]?.state.currentLevelIndex).toBe(1);

    const expiredLevel1: GameEngineState = {
      ...expiredLevel0,
      currentLevelIndex: 1,
    };
    const prev = planGameCommandTransitions(
      expiredLevel1,
      levels,
      20_000,
      { type: "PREVIOUS_LEVEL", expectedRevision: 1 },
      justExpired,
    );
    expect(prev).toHaveLength(1);
    expect(prev[0]?.state.currentLevelIndex).toBe(0);

    const adjusted = planGameCommandTransitions(
      expiredLevel0,
      levels,
      20_000,
      { type: "ADJUST_TIME", expectedRevision: 1, amount: 60 },
      justExpired,
    );
    expect(adjusted).toHaveLength(1);
    expect(adjusted[0]?.state.currentLevelIndex).toBe(0);

    const paused = planGameCommandTransitions(
      expiredLevel0,
      levels,
      20_000,
      { type: "PAUSE", expectedRevision: 1 },
      justExpired,
    );
    expect(paused).toHaveLength(2);
    expect(paused[0]?.eventType).toBe("AUTO_LEVEL_ADVANCED");
    expect(paused[1]?.state.status).toBe("PAUSED");
    expect(paused[1]?.state.currentLevelIndex).toBe(1);

    const expiredLast: GameEngineState = {
      ...expiredLevel0,
      currentLevelIndex: levels.length - 1,
    };
    const pausedLast = planGameCommandTransitions(
      expiredLast,
      levels,
      20_000,
      { type: "PAUSE", expectedRevision: 1 },
      justExpired,
    );
    expect(pausedLast).toHaveLength(1);
    expect(pausedLast[0]?.eventType).toBe("LAST_LEVEL_EXPIRED");
    expect(pausedLast[0]?.state.status).toBe("PAUSED");

    const finished = planGameCommandTransitions(
      expiredLevel0,
      levels,
      20_000,
      { type: "FINISH", expectedRevision: 1 },
      justExpired,
    );
    expect(finished).toHaveLength(1);
    expect(finished[0]?.state.status).toBe("FINISHED");
  });

  it("rejects resuming an expired last level at 00:00 and rejects chip values below 1", () => {
    const pausedLastZero: GameEngineState = {
      ...draftState(),
      status: "PAUSED",
      currentLevelIndex: levels.length - 1,
      pausedRemainingMs: 0,
    };
    expect(() =>
      applyGameCommand(pausedLastZero, levels, 20_000, {
        type: "RESUME",
        expectedRevision: 1,
      }),
    ).toThrow();

    expect(() =>
      applyGameCommand(draftState(), levels, 20_000, {
        type: "SET_METRIC",
        expectedRevision: 0,
        metric: "rebuyChipValue",
        value: 0,
      }),
    ).toThrow();
    expect(() =>
      applyGameCommand(draftState(), levels, 20_000, {
        type: "SET_METRIC",
        expectedRevision: 0,
        metric: "entryChipValue",
        value: 0,
      }),
    ).toThrow();
  });
});
