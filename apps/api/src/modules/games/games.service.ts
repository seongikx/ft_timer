import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type {
  CreateGameInput,
  GameCommandInput,
  GameSnapshot,
  GameSummary,
} from "@ft-timer/contracts";
import { and, desc, eq } from "drizzle-orm";

import { DATABASE } from "../../common/database/database.constants.js";
import type { Database } from "../../common/database/database.module.js";
import { gameEvents, games, type GameRow } from "../../db/schema.js";
import { BlindStructuresService } from "../blind-structures/blind-structures.service.js";
import { OrganizationsService } from "../organizations/organizations.service.js";
import { RealtimeService } from "../realtime/realtime.service.js";
import {
  applyGameCommand,
  type GameEngineState,
  type GameTransition,
  reconcileExpiredGame,
} from "./game-engine.js";

@Injectable()
export class GamesService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly organizations: OrganizationsService,
    private readonly structures: BlindStructuresService,
    private readonly realtime: RealtimeService,
  ) {}

  async list(organizationId: string, userId: string): Promise<GameSummary[]> {
    await this.organizations.requireMembership(organizationId, userId);
    const rows = await this.db
      .select()
      .from(games)
      .where(eq(games.organizationId, organizationId))
      .orderBy(desc(games.updatedAt));

    return rows.map((game) => ({
      id: game.id,
      organizationId: game.organizationId,
      name: game.name,
      status: game.status,
      revision: game.revision,
      currentLevelIndex: game.currentLevelIndex,
      playersRemaining: game.playersRemaining,
      entries: game.entries,
      scheduledAt: game.scheduledAt?.toISOString() ?? null,
      updatedAt: game.updatedAt.toISOString(),
    }));
  }

  async create(userId: string, input: CreateGameInput): Promise<GameSnapshot> {
    await this.organizations.requireMembership(input.organizationId, userId, [
      "OWNER",
      "MANAGER",
      "DEALER",
    ]);
    const structure = await this.structures.requireOwnedStructure(
      input.blindStructureId,
      input.organizationId,
    );

    const [game] = await this.db
      .insert(games)
      .values({
        organizationId: input.organizationId,
        blindStructureId: input.blindStructureId,
        name: input.name,
        scheduledAt: input.scheduledAt ? new Date(input.scheduledAt) : null,
        initialPlayers: input.initialPlayers,
        playersRemaining: input.initialPlayers,
        entryChipValue: structure.startingStack,
        rebuyChipValue: structure.startingStack,
        entries: input.initialPlayers,
        totalChips: input.initialPlayers * structure.startingStack,
      })
      .returning();
    if (!game) throw new Error("Game insert returned no row.");

    await this.db.insert(gameEvents).values({
      gameId: game.id,
      sequence: 0,
      type: "GAME_CREATED",
      actorUserId: userId,
      payload: { initialPlayers: input.initialPlayers },
    });
    return this.getById(game.id, userId);
  }

  async getById(id: string, userId: string): Promise<GameSnapshot> {
    const game = await this.loadGame(id);
    await this.organizations.requireMembership(game.organizationId, userId);
    return this.toSnapshot(game);
  }

  async getDisplaySnapshot(id: string): Promise<GameSnapshot> {
    return this.toSnapshot(await this.loadGame(id));
  }

  async command(
    id: string,
    userId: string,
    command: GameCommandInput,
  ): Promise<GameSnapshot> {
    const game = await this.loadGame(id);
    await this.organizations.requireMembership(game.organizationId, userId, [
      "OWNER",
      "MANAGER",
      "DEALER",
    ]);
    if (game.revision !== command.expectedRevision) {
      throw new ConflictException({
        code: "STALE_GAME_REVISION",
        message: "다른 화면에서 게임 상태가 변경되었습니다.",
        currentRevision: game.revision,
      });
    }

    const structure = await this.structures.getForGame(game.blindStructureId);
    const transition = applyGameCommand(
      this.toEngineState(game),
      structure.levels,
      structure.startingStack,
      command,
    );
    await this.persistTransition(game, userId, transition);
    const snapshot = await this.getById(id, userId);
    await this.realtime.broadcastGame(snapshot, transition.eventType);
    return snapshot;
  }

  async reconcile(
    id: string,
    userId: string,
    expectedRevision: number,
  ): Promise<GameSnapshot> {
    const game = await this.loadGame(id);
    await this.organizations.requireMembership(game.organizationId, userId);
    if (game.revision !== expectedRevision) {
      throw new ConflictException({
        code: "STALE_GAME_REVISION",
        message: "이미 최신 게임 상태가 있습니다.",
        currentRevision: game.revision,
      });
    }

    const structure = await this.structures.getForGame(game.blindStructureId);
    const transition = reconcileExpiredGame(
      this.toEngineState(game),
      structure.levels,
    );
    if (transition) {
      await this.persistTransition(game, userId, transition);
    }
    const snapshot = await this.getById(id, userId);
    if (transition) {
      await this.realtime.broadcastGame(snapshot, transition.eventType);
    }
    return snapshot;
  }

  async reconcileForDisplay(
    id: string,
    expectedRevision: number,
  ): Promise<GameSnapshot> {
    const game = await this.loadGame(id);
    if (game.revision !== expectedRevision) {
      throw new ConflictException({
        code: "STALE_GAME_REVISION",
        message: "이미 최신 게임 상태가 있습니다.",
        currentRevision: game.revision,
      });
    }
    const structure = await this.structures.getForGame(game.blindStructureId);
    const transition = reconcileExpiredGame(
      this.toEngineState(game),
      structure.levels,
    );
    if (transition) {
      await this.persistTransition(game, null, transition);
    }
    const snapshot = await this.getDisplaySnapshot(id);
    if (transition) {
      await this.realtime.broadcastGame(snapshot, transition.eventType);
    }
    return snapshot;
  }

  private async persistTransition(
    game: GameRow,
    userId: string | null,
    transition: GameTransition,
  ): Promise<void> {
    const { totalPlayers, ...persistedState } = transition.state;
    await this.db.transaction(async (transaction) => {
      const [updated] = await transaction
        .update(games)
        .set({
          ...persistedState,
          initialPlayers: totalPlayers,
          revision: game.revision + 1,
          updatedAt: new Date(),
        })
        .where(and(eq(games.id, game.id), eq(games.revision, game.revision)))
        .returning({ revision: games.revision });

      if (!updated) {
        throw new ConflictException({
          code: "STALE_GAME_REVISION",
          message: "다른 화면에서 게임 상태가 먼저 변경되었습니다.",
        });
      }

      await transaction.insert(gameEvents).values({
        gameId: game.id,
        sequence: updated.revision,
        type: transition.eventType,
        actorUserId: userId,
        payload: transition.payload,
      });
    });
  }

  private async loadGame(id: string): Promise<GameRow> {
    const [game] = await this.db
      .select()
      .from(games)
      .where(eq(games.id, id))
      .limit(1);
    if (!game) throw new NotFoundException("게임을 찾을 수 없습니다.");
    return game;
  }

  private async toSnapshot(game: GameRow): Promise<GameSnapshot> {
    const structure = await this.structures.getForGame(game.blindStructureId);
    return {
      id: game.id,
      organizationId: game.organizationId,
      name: game.name,
      status: game.status,
      revision: game.revision,
      currentLevelIndex: game.currentLevelIndex,
      phaseStartedAt: game.phaseStartedAt?.toISOString() ?? null,
      phaseEndsAt: game.phaseEndsAt?.toISOString() ?? null,
      pausedRemainingMs: game.pausedRemainingMs,
      totalPlayers: game.initialPlayers,
      playersRemaining: game.playersRemaining,
      reservationChipValue: game.reservationChipValue,
      reservationChipCount: game.reservationChipCount,
      rebuyChipValue: game.rebuyChipValue || structure.startingStack,
      entryChipValue: game.entryChipValue || structure.startingStack,
      entries: game.entries,
      rebuys: game.rebuys,
      addons: game.addons,
      totalChips: game.totalChips,
      chipAverage:
        game.playersRemaining > 0
          ? Math.floor(game.totalChips / game.playersRemaining)
          : 0,
      serverNow: new Date().toISOString(),
      structure,
    };
  }

  private toEngineState(game: GameRow): GameEngineState {
    return {
      status: game.status,
      currentLevelIndex: game.currentLevelIndex,
      phaseStartedAt: game.phaseStartedAt,
      phaseEndsAt: game.phaseEndsAt,
      pausedRemainingMs: game.pausedRemainingMs,
      totalPlayers: game.initialPlayers,
      playersRemaining: game.playersRemaining,
      reservationChipValue: game.reservationChipValue,
      reservationChipCount: game.reservationChipCount,
      rebuyChipValue: game.rebuyChipValue,
      entryChipValue: game.entryChipValue,
      entries: game.entries,
      rebuys: game.rebuys,
      addons: game.addons,
      totalChips: game.totalChips,
    };
  }
}
