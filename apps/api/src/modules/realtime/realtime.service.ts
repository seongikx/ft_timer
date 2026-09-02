import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { GameRealtimeEvent, GameSnapshot } from "@ft-timer/contracts";

@Injectable()
export class RealtimeService {
  private readonly supabase: SupabaseClient | null;

  constructor(config: ConfigService) {
    const url = config.get<string>("SUPABASE_URL");
    const serviceKey = config.get<string>("SUPABASE_SERVICE_ROLE_KEY");
    this.supabase =
      url &&
      serviceKey &&
      !url.includes("your-project") &&
      !serviceKey.startsWith("your-")
        ? createClient(url, serviceKey, {
            auth: { autoRefreshToken: false, persistSession: false },
          })
        : null;
  }

  async broadcastGame(snapshot: GameSnapshot, type: string): Promise<void> {
    await this.broadcast({
      gameId: snapshot.id,
      revision: snapshot.revision,
      type,
      serverNow: snapshot.serverNow,
      snapshot,
    });
  }

  async broadcast(event: GameRealtimeEvent): Promise<void> {
    if (!this.supabase) return;
    const channel = this.supabase.channel(`game:${event.gameId}`);
    await channel.send({
      type: "broadcast",
      event: "game_state_changed",
      payload: event,
    });
    await this.supabase.removeChannel(channel);
  }
}
