import type { GameRealtimeEvent } from "@ft-timer/contracts";

function channelName(gameId: string) {
  return `ft-timer:game:${gameId}`;
}

function isDevelopmentAuth() {
  return process.env.NEXT_PUBLIC_AUTH_MODE === "development";
}

export function publishLocalGameEvent(event: GameRealtimeEvent) {
  if (!isDevelopmentAuth() || typeof window === "undefined") return;
  if (typeof BroadcastChannel !== "undefined") {
    const channel = new BroadcastChannel(channelName(event.gameId));
    channel.postMessage(event);
    channel.close();
    return;
  }
  window.localStorage.setItem(
    channelName(event.gameId),
    JSON.stringify({ ...event, localEventId: crypto.randomUUID() }),
  );
}

export function subscribeLocalGameEvents(
  gameId: string,
  listener: (event: GameRealtimeEvent) => void,
) {
  if (!isDevelopmentAuth() || typeof window === "undefined") {
    return () => undefined;
  }
  if (typeof BroadcastChannel !== "undefined") {
    const channel = new BroadcastChannel(channelName(gameId));
    channel.onmessage = (message: MessageEvent<GameRealtimeEvent>) => {
      if (message.data.gameId === gameId) listener(message.data);
    };
    return () => channel.close();
  }
  const storageListener = (event: StorageEvent) => {
    if (event.key !== channelName(gameId) || !event.newValue) return;
    const message = JSON.parse(event.newValue) as GameRealtimeEvent;
    if (message.gameId === gameId) listener(message);
  };
  window.addEventListener("storage", storageListener);
  return () => window.removeEventListener("storage", storageListener);
}
