import { BadRequestException } from "@nestjs/common";
import type {
  BlindLevel,
  GameCommandInput,
  GameMetric,
  GameStatus,
} from "@ft-timer/contracts";

export interface GameEngineState {
  status: GameStatus;
  currentLevelIndex: number;
  phaseStartedAt: Date | null;
  phaseEndsAt: Date | null;
  pausedRemainingMs: number | null;
  totalPlayers: number;
  playersRemaining: number;
  reservationChipValue: number;
  reservationChipCount: number;
  rebuyChipValue: number;
  entryChipValue: number;
  entries: number;
  rebuys: number;
  addons: number;
  totalChips: number;
}

export interface GameTransition {
  state: GameEngineState;
  eventType: string;
  payload: Record<string, unknown>;
}

const SKIP_PRE_RECONCILE = new Set<GameCommandInput["type"]>([
  "FINISH",
  "NEXT_LEVEL",
  "PREVIOUS_LEVEL",
  "ADJUST_TIME",
]);

export function planGameCommandTransitions(
  current: GameEngineState,
  levels: BlindLevel[],
  startingStack: number,
  command: GameCommandInput,
  now = new Date(),
): GameTransition[] {
  const expired = SKIP_PRE_RECONCILE.has(command.type)
    ? null
    : reconcileExpiredGame(current, levels, now);
  if (!expired) {
    return [applyGameCommand(current, levels, startingStack, command, now)];
  }
  if (command.type === "PAUSE" && expired.state.status === "PAUSED") {
    return [expired];
  }
  return [
    expired,
    applyGameCommand(expired.state, levels, startingStack, command, now),
  ];
}

export function applyGameCommand(
  current: GameEngineState,
  levels: BlindLevel[],
  startingStack: number,
  command: GameCommandInput,
  now = new Date(),
): GameTransition {
  if (levels.length === 0) {
    throw new BadRequestException("블라인드 레벨이 비어 있습니다.");
  }

  const state = { ...current };
  const currentLevel = levels[state.currentLevelIndex];
  if (!currentLevel) {
    throw new BadRequestException("현재 블라인드 레벨이 올바르지 않습니다.");
  }

  switch (command.type) {
    case "START": {
      requireStatus(state, ["DRAFT"]);
      const durationMs = currentLevel.durationSeconds * 1_000;
      state.status = "RUNNING";
      state.phaseStartedAt = now;
      state.phaseEndsAt = new Date(now.getTime() + durationMs);
      state.pausedRemainingMs = null;
      break;
    }
    case "PAUSE": {
      requireStatus(state, ["RUNNING"]);
      state.status = "PAUSED";
      state.pausedRemainingMs = Math.max(
        0,
        (state.phaseEndsAt?.getTime() ?? now.getTime()) - now.getTime(),
      );
      state.phaseStartedAt = null;
      state.phaseEndsAt = null;
      break;
    }
    case "RESUME": {
      requireStatus(state, ["PAUSED"]);
      if (
        state.currentLevelIndex >= levels.length - 1 &&
        (state.pausedRemainingMs ?? 0) <= 0
      ) {
        throw new BadRequestException(
          "마지막 레벨의 남은 시간이 0입니다. 시간을 추가하거나 게임을 종료해 주세요.",
        );
      }
      const remainingMs =
        state.pausedRemainingMs ?? currentLevel.durationSeconds * 1_000;
      state.status = "RUNNING";
      state.phaseStartedAt = now;
      state.phaseEndsAt = new Date(now.getTime() + remainingMs);
      state.pausedRemainingMs = null;
      break;
    }
    case "NEXT_LEVEL":
      moveLevel(state, levels, 1, now);
      break;
    case "PREVIOUS_LEVEL":
      moveLevel(state, levels, -1, now);
      break;
    case "ADD_ENTRY":
      requireNotFinished(state);
      state.entries += 1;
      state.playersRemaining += 1;
      state.totalPlayers += 1;
      state.totalChips += positiveAmount(
        command.amount,
        state.entryChipValue || startingStack,
      );
      break;
    case "ADD_REBUY":
      requireNotFinished(state);
      state.rebuys += 1;
      state.playersRemaining += 1;
      state.totalPlayers = Math.max(state.totalPlayers, state.playersRemaining);
      state.totalChips += positiveAmount(
        command.amount,
        state.rebuyChipValue || state.entryChipValue || startingStack,
      );
      break;
    case "ADD_ADDON":
      requireNotFinished(state);
      state.addons += 1;
      state.totalChips += positiveAmount(
        command.amount,
        state.entryChipValue || startingStack,
      );
      break;
    case "PLAYER_ELIMINATED":
      requireStatus(state, ["RUNNING", "PAUSED"]);
      if (state.playersRemaining <= 1) {
        throw new BadRequestException("우승자 한 명은 남아 있어야 합니다.");
      }
      state.playersRemaining -= 1;
      break;
    case "PLAYER_REINSTATED":
      requireStatus(state, ["RUNNING", "PAUSED"]);
      if (state.playersRemaining >= state.totalPlayers) {
        throw new BadRequestException("복귀시킬 플레이어가 없습니다.");
      }
      state.playersRemaining += 1;
      break;
    case "ADJUST_CHIPS": {
      requireNotFinished(state);
      const amount = command.amount;
      if (!amount || state.totalChips + amount <= 0) {
        throw new BadRequestException("전체 칩 수가 0보다 커야 합니다.");
      }
      state.totalChips += amount;
      break;
    }
    case "ADJUST_TIME": {
      requireStatus(state, ["RUNNING", "PAUSED"]);
      if (!command.amount || Math.abs(command.amount) > 86_400) {
        throw new BadRequestException(
          "시간 조정은 최대 24시간(±86,400초)까지 가능합니다.",
        );
      }
      const amountMs = command.amount * 1_000;
      if (state.status === "RUNNING") {
        const adjusted =
          (state.phaseEndsAt?.getTime() ?? now.getTime()) + amountMs;
        state.phaseEndsAt = new Date(Math.max(now.getTime(), adjusted));
      } else {
        state.pausedRemainingMs = Math.max(
          0,
          (state.pausedRemainingMs ?? 0) + amountMs,
        );
      }
      break;
    }
    case "SET_METRIC":
      requireNotFinished(state);
      setMetric(state, command.metric, command.value);
      break;
    case "FINISH":
      requireStatus(state, ["RUNNING", "PAUSED"]);
      finish(state);
      break;
  }

  return {
    state,
    eventType: eventTypeFor(command.type),
    payload: {
      ...(command.amount === undefined ? {} : { amount: command.amount }),
      ...(command.metric === undefined ? {} : { metric: command.metric }),
      ...(command.value === undefined ? {} : { value: command.value }),
    },
  };
}

function setMetric(
  state: GameEngineState,
  metric: GameMetric | undefined,
  value: number | undefined,
) {
  if (metric === undefined || value === undefined) {
    throw new BadRequestException("변경할 운영 수치와 값이 필요합니다.");
  }
  if (
    (metric === "rebuyChipValue" || metric === "entryChipValue") &&
    value < 1
  ) {
    throw new BadRequestException("칩 밸류는 1 이상이어야 합니다.");
  }
  if (metric === "totalPlayers" && value < 1) {
    throw new BadRequestException("총 인원은 1명 이상이어야 합니다.");
  }
  if (metric === "totalPlayers" && value < state.playersRemaining) {
    throw new BadRequestException(
      "총 인원은 현재 남은 인원보다 작을 수 없습니다.",
    );
  }
  if (
    metric === "playersRemaining" &&
    value < 1 &&
    (state.status === "RUNNING" || state.status === "PAUSED")
  ) {
    throw new BadRequestException("우승자 한 명은 남아 있어야 합니다.");
  }
  if (metric === "playersRemaining" && value > state.totalPlayers) {
    throw new BadRequestException("남은 인원은 총 인원보다 클 수 없습니다.");
  }
  state[metric] = value;
}

function eventTypeFor(type: GameCommandInput["type"]): string {
  return {
    START: "GAME_STARTED",
    PAUSE: "GAME_PAUSED",
    RESUME: "GAME_RESUMED",
    NEXT_LEVEL: "LEVEL_ADVANCED",
    PREVIOUS_LEVEL: "LEVEL_REVERSED",
    ADD_ENTRY: "ENTRY_UPDATED",
    ADD_REBUY: "REBUY_UPDATED",
    ADD_ADDON: "ADDON_UPDATED",
    PLAYER_ELIMINATED: "PLAYER_COUNT_UPDATED",
    PLAYER_REINSTATED: "PLAYER_COUNT_UPDATED",
    ADJUST_CHIPS: "CHIP_COUNT_UPDATED",
    ADJUST_TIME: "TIMER_ADJUSTED",
    SET_METRIC: "GAME_METRIC_UPDATED",
    FINISH: "GAME_FINISHED",
  }[type];
}

export function reconcileExpiredGame(
  current: GameEngineState,
  levels: BlindLevel[],
  now = new Date(),
): GameTransition | null {
  if (
    current.status !== "RUNNING" ||
    !current.phaseEndsAt ||
    current.phaseEndsAt.getTime() > now.getTime()
  ) {
    return null;
  }

  const state = { ...current };
  let cursorMs = current.phaseEndsAt.getTime();
  let advancedLevels = 0;

  while (cursorMs <= now.getTime()) {
    if (state.currentLevelIndex >= levels.length - 1) {
      state.status = "PAUSED";
      state.phaseStartedAt = null;
      state.phaseEndsAt = null;
      state.pausedRemainingMs = 0;
      break;
    }
    state.currentLevelIndex += 1;
    advancedLevels += 1;
    const level = levels[state.currentLevelIndex];
    if (!level) break;
    cursorMs += level.durationSeconds * 1_000;
  }

  if (state.status === "RUNNING") {
    state.phaseStartedAt = new Date(
      cursorMs -
        (levels[state.currentLevelIndex]?.durationSeconds ?? 0) * 1_000,
    );
    state.phaseEndsAt = new Date(cursorMs);
    state.pausedRemainingMs = null;
  }

  return {
    state,
    eventType:
      state.status === "PAUSED" ? "LAST_LEVEL_EXPIRED" : "AUTO_LEVEL_ADVANCED",
    payload: { advancedLevels },
  };
}

function moveLevel(
  state: GameEngineState,
  levels: BlindLevel[],
  direction: 1 | -1,
  now: Date,
) {
  requireStatus(state, ["RUNNING", "PAUSED"]);
  const target = state.currentLevelIndex + direction;
  if (target < 0) {
    throw new BadRequestException("첫 번째 레벨입니다.");
  }
  if (target >= levels.length) {
    throw new BadRequestException(
      "마지막 레벨입니다. 게임을 종료하려면 종료 버튼을 사용해 주세요.",
    );
  }

  state.currentLevelIndex = target;
  const durationMs = (levels[target]?.durationSeconds ?? 0) * 1_000;
  if (state.status === "RUNNING") {
    state.phaseStartedAt = now;
    state.phaseEndsAt = new Date(now.getTime() + durationMs);
    state.pausedRemainingMs = null;
  } else {
    state.phaseStartedAt = null;
    state.phaseEndsAt = null;
    state.pausedRemainingMs = durationMs;
  }
}

function finish(state: GameEngineState) {
  state.status = "FINISHED";
  state.phaseStartedAt = null;
  state.phaseEndsAt = null;
  state.pausedRemainingMs = null;
}

function positiveAmount(amount: number | undefined, fallback: number): number {
  const resolved = amount ?? fallback;
  if (resolved <= 0) {
    throw new BadRequestException("추가 칩 수는 0보다 커야 합니다.");
  }
  return resolved;
}

function requireStatus(state: GameEngineState, allowed: GameStatus[]) {
  if (!allowed.includes(state.status)) {
    throw new BadRequestException(
      `현재 게임 상태(${state.status})에서는 실행할 수 없습니다.`,
    );
  }
}

function requireNotFinished(state: GameEngineState) {
  if (state.status === "FINISHED" || state.status === "CANCELED") {
    throw new BadRequestException("종료된 게임은 변경할 수 없습니다.");
  }
}
