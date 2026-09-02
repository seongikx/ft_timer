import type { GameSnapshot } from "@ft-timer/contracts";

export type SynchronizedGameSnapshot = GameSnapshot & {
  clockOffsetMs: number;
};

export function synchronizeGameSnapshot(
  snapshot: GameSnapshot,
): SynchronizedGameSnapshot {
  return {
    ...snapshot,
    clockOffsetMs: Date.parse(snapshot.serverNow) - Date.now(),
  };
}
