import type { DisplayGameSnapshot, GameSnapshot } from "@ft-timer/contracts";

export type SynchronizedGameSnapshot<
  T extends DisplayGameSnapshot = GameSnapshot,
> = T & {
  clockOffsetMs: number;
};

export function synchronizeGameSnapshot<T extends DisplayGameSnapshot>(
  snapshot: T,
  requestStartedAtMs?: number,
): SynchronizedGameSnapshot<T> {
  const now = Date.now();
  const referenceClientMs =
    requestStartedAtMs !== undefined ? (requestStartedAtMs + now) / 2 : now;
  return {
    ...snapshot,
    clockOffsetMs: Date.parse(snapshot.serverNow) - referenceClientMs,
  };
}
