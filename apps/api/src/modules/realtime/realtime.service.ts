import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { GameRealtimeEvent } from "@ft-timer/contracts";

@Injectable()
export class RealtimeService {
  private readonly logger = new Logger(RealtimeService.name);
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

  notifyGameChanged(event: Omit<GameRealtimeEvent, "snapshot">): void {
    if (!this.supabase) return;
    void this.broadcast(event);
  }

  private async broadcast(
    event: Omit<GameRealtimeEvent, "snapshot">,
  ): Promise<void> {
    if (!this.supabase) return;
    const channel = this.supabase.channel(`game:${event.gameId}`);
    try {
      await channel.httpSend("game_state_changed", event);
    } catch (error) {
      this.logger.warn(
        `Broadcast failed for game ${event.gameId}: ${error instanceof Error ? error.message : "unknown"}`,
      );
    } finally {
      await this.supabase.removeChannel(channel);
    }
  }
}
