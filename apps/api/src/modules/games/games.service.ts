import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type {
  BlindStructure,
  CreateGameInput,
  DisplayGameSnapshot,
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
  type GameEngineState,
  type GameTransition,
  planGameCommandTransitions,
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
    await this.structures.requireOwnedStructure(
      input.blindStructureId,
      input.organizationId,
    );
    const structure = await this.structures.getForGame(input.blindStructureId);

    const game = await this.db.transaction(async (transaction) => {
      const [inserted] = await transaction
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
      if (!inserted) throw new Error("Game insert returned no row.");

      await transaction.insert(gameEvents).values({
        gameId: inserted.id,
        sequence: 0,
        type: "GAME_CREATED",
        actorUserId: userId,
        payload: { initialPlayers: input.initialPlayers },
      });
      return inserted;
    });
    return this.buildSnapshot(game, structure);
  }

  async getById(id: string, userId: string): Promise<GameSnapshot> {
    const game = await this.loadGame(id);
    await this.organizations.requireMembership(game.organizationId, userId);
    const structure = await this.structures.getForGame(game.blindStructureId);
    return this.buildSnapshot(game, structure);
  }

  async getDisplaySnapshot(id: string): Promise<DisplayGameSnapshot> {
    const game = await this.loadGame(id);
    const structure = await this.structures.getForGame(game.blindStructureId);
    return this.toDisplaySnapshot(game, structure);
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
    const now = new Date();
    const transitions = planGameCommandTransitions(
      this.toEngineState(game),
      structure.levels,
      structure.startingStack,
      command,
      now,
    );

    const updatedGame = await this.persistTransitions(
      game,
      userId,
      transitions,
    );
    const snapshot = this.buildSnapshot(updatedGame, structure);
    const lastEvent = transitions[transitions.length - 1];
    if (lastEvent) {
      this.realtime.notifyGameChanged({
        gameId: snapshot.id,
        revision: snapshot.revision,
        type: lastEvent.eventType,
        serverNow: snapshot.serverNow,
      });
    }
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
    const updatedGame = transition
      ? await this.persistTransitions(game, userId, [transition])
      : game;
    const snapshot = this.buildSnapshot(updatedGame, structure);
    if (transition) {
      this.realtime.notifyGameChanged({
        gameId: snapshot.id,
        revision: snapshot.revision,
        type: transition.eventType,
        serverNow: snapshot.serverNow,
      });
    }
    return snapshot;
  }

  async reconcileForDisplay(
    id: string,
    expectedRevision: number,
  ): Promise<DisplayGameSnapshot> {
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
    const updatedGame = transition
      ? await this.persistTransitions(game, null, [transition])
      : game;
    const snapshot = this.toDisplaySnapshot(updatedGame, structure);
    if (transition) {
      this.realtime.notifyGameChanged({
        gameId: snapshot.id,
        revision: snapshot.revision,
        type: transition.eventType,
        serverNow: snapshot.serverNow,
      });
    }
    return snapshot;
  }

  private async persistTransitions(
    game: GameRow,
    userId: string | null,
    transitions: GameTransition[],
  ): Promise<GameRow> {
    const finalTransition = transitions[transitions.length - 1];
    if (!finalTransition) return game;

    const { totalPlayers, ...persistedState } = finalTransition.state;
    const nextRevision = game.revision + transitions.length;
    return this.db.transaction(async (transaction) => {
      const [updated] = await transaction
        .update(games)
        .set({
          ...persistedState,
          initialPlayers: totalPlayers,
          revision: nextRevision,
          updatedAt: new Date(),
        })
        .where(and(eq(games.id, game.id), eq(games.revision, game.revision)))
        .returning();

      if (!updated) {
        throw new ConflictException({
          code: "STALE_GAME_REVISION",
          message: "다른 화면에서 게임 상태가 먼저 변경되었습니다.",
        });
      }

      await transaction.insert(gameEvents).values(
        transitions.map((transition, index) => ({
          gameId: game.id,
          sequence: game.revision + 1 + index,
          type: transition.eventType,
          actorUserId: userId,
          payload: transition.payload,
        })),
      );
      return updated;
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

  private buildSnapshot(
    game: GameRow,
    structure: BlindStructure,
  ): GameSnapshot {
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
      rebuyChipValue: game.rebuyChipValue,
      entryChipValue: game.entryChipValue,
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

  private toDisplaySnapshot(
    game: GameRow,
    structure: BlindStructure,
  ): DisplayGameSnapshot {
    const { organizationId: _orgId, ...snapshot } = this.buildSnapshot(
      game,
      structure,
    );
    return {
      ...snapshot,
      structure: {
        name: structure.name,
        startingStack: structure.startingStack,
        levels: structure.levels.map(({ id: _levelId, ...level }) => level),
      },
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
