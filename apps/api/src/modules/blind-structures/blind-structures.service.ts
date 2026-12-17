import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type {
  BlindLevel,
  BlindStructure,
  CreateBlindStructureInput,
  UpdateBlindStructureInput,
} from "@ft-timer/contracts";
import { and, asc, eq, inArray, sql } from "drizzle-orm";

import { DATABASE } from "../../common/database/database.constants.js";
import type { Database } from "../../common/database/database.module.js";
import {
  blindLevels,
  blindStructures,
  gameEvents,
  games,
} from "../../db/schema.js";
import { OrganizationsService } from "../organizations/organizations.service.js";
import { RealtimeService } from "../realtime/realtime.service.js";

@Injectable()
export class BlindStructuresService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly organizations: OrganizationsService,
    private readonly realtime: RealtimeService,
  ) {}

  async list(
    organizationId: string,
    userId: string,
  ): Promise<BlindStructure[]> {
    await this.organizations.requireMembership(organizationId, userId);

    const structures = await this.db
      .select()
      .from(blindStructures)
      .where(eq(blindStructures.organizationId, organizationId))
      .orderBy(asc(blindStructures.createdAt));

    if (structures.length === 0) return [];

    const allLevels = await this.db
      .select()
      .from(blindLevels)
      .where(
        inArray(
          blindLevels.blindStructureId,
          structures.map((structure) => structure.id),
        ),
      )
      .orderBy(asc(blindLevels.position));

    const levelsByStructure = new Map<string, BlindLevel[]>();
    for (const level of allLevels) {
      const bucket = levelsByStructure.get(level.blindStructureId);
      const mapped = this.mapLevel(level);
      if (bucket) bucket.push(mapped);
      else levelsByStructure.set(level.blindStructureId, [mapped]);
    }

    return structures.map((structure) => ({
      id: structure.id,
      organizationId: structure.organizationId,
      name: structure.name,
      startingStack: structure.startingStack,
      levels: levelsByStructure.get(structure.id) ?? [],
    }));
  }

  async getById(id: string, userId: string): Promise<BlindStructure> {
    const structure = await this.getForGame(id);
    await this.organizations.requireMembership(
      structure.organizationId,
      userId,
    );
    return structure;
  }

  async getForGame(id: string): Promise<BlindStructure> {
    const [structure] = await this.db
      .select()
      .from(blindStructures)
      .where(eq(blindStructures.id, id))
      .limit(1);

    if (!structure) {
      throw new NotFoundException("블라인드 구조를 찾을 수 없습니다.");
    }
    const levels = await this.db
      .select()
      .from(blindLevels)
      .where(eq(blindLevels.blindStructureId, id))
      .orderBy(asc(blindLevels.position));

    return {
      id: structure.id,
      organizationId: structure.organizationId,
      name: structure.name,
      startingStack: structure.startingStack,
      levels: levels.map(this.mapLevel),
    };
  }

  async create(
    userId: string,
    input: CreateBlindStructureInput,
  ): Promise<BlindStructure> {
    await this.organizations.requireMembership(input.organizationId, userId, [
      "OWNER",
      "MANAGER",
    ]);

    const structureId = await this.db.transaction(async (transaction) => {
      const [structure] = await transaction
        .insert(blindStructures)
        .values({
          organizationId: input.organizationId,
          name: input.name,
          startingStack: input.startingStack,
        })
        .returning({ id: blindStructures.id });
      if (!structure)
        throw new Error("Blind structure insert returned no row.");

      await transaction.insert(blindLevels).values(
        input.levels.map((level, position) => ({
          blindStructureId: structure.id,
          position,
          type: level.type,
          durationSeconds: level.durationSeconds,
          smallBlind: level.type === "BLIND" ? level.smallBlind : null,
          bigBlind: level.type === "BLIND" ? level.bigBlind : null,
          ante: level.type === "BLIND" ? level.ante : null,
          label: level.label,
        })),
      );

      return structure.id;
    });

    return this.getForGame(structureId);
  }

  async update(
    userId: string,
    id: string,
    input: UpdateBlindStructureInput,
  ): Promise<BlindStructure> {
    const current = await this.getForGame(id);
    await this.organizations.requireMembership(current.organizationId, userId, [
      "OWNER",
      "MANAGER",
    ]);

    const changedGames = await this.db.transaction(async (transaction) => {
      await transaction
        .select({ id: blindStructures.id })
        .from(blindStructures)
        .where(eq(blindStructures.id, id))
        .for("update");

      const [activeGame] = await transaction
        .select({ id: games.id, name: games.name })
        .from(games)
        .where(
          and(
            eq(games.blindStructureId, id),
            inArray(games.status, ["RUNNING", "PAUSED"]),
          ),
        )
        .limit(1);
      if (activeGame) {
        throw new ConflictException(
          `진행 중이거나 일시정지된 게임(${activeGame.name})에서 사용 중인 블라인드 구조는 수정할 수 없습니다.`,
        );
      }

      await transaction
        .update(blindStructures)
        .set({
          name: input.name,
          startingStack: input.startingStack,
          updatedAt: new Date(),
        })
        .where(eq(blindStructures.id, id));
      await transaction
        .delete(blindLevels)
        .where(eq(blindLevels.blindStructureId, id));
      await transaction.insert(blindLevels).values(
        input.levels.map((level, position) => ({
          blindStructureId: id,
          position,
          type: level.type,
          durationSeconds: level.durationSeconds,
          smallBlind: level.type === "BLIND" ? level.smallBlind : null,
          bigBlind: level.type === "BLIND" ? level.bigBlind : null,
          ante: level.type === "BLIND" ? level.ante : null,
          label: level.label,
        })),
      );

      const draftGames = await transaction
        .select({
          id: games.id,
          currentLevelIndex: games.currentLevelIndex,
        })
        .from(games)
        .where(and(eq(games.blindStructureId, id), eq(games.status, "DRAFT")));

      const changed: { gameId: string; revision: number }[] = [];
      for (const game of draftGames) {
        const [updated] = await transaction
          .update(games)
          .set({
            currentLevelIndex: Math.min(
              game.currentLevelIndex,
              input.levels.length - 1,
            ),
            revision: sql`${games.revision} + 1`,
            updatedAt: new Date(),
          })
          .where(eq(games.id, game.id))
          .returning({ revision: games.revision });
        if (!updated) continue;

        await transaction.insert(gameEvents).values({
          gameId: game.id,
          sequence: updated.revision,
          type: "BLIND_STRUCTURE_CHANGED",
          actorUserId: userId,
          payload: { structureId: id },
        });
        changed.push({ gameId: game.id, revision: updated.revision });
      }
      return changed;
    });

    const serverNow = new Date().toISOString();
    for (const { gameId, revision } of changedGames) {
      this.realtime.notifyGameChanged({
        gameId,
        revision,
        type: "BLIND_STRUCTURE_CHANGED",
        serverNow,
      });
    }
    return this.getForGame(id);
  }

  async remove(userId: string, id: string): Promise<{ deleted: true }> {
    const structure = await this.getForGame(id);
    await this.organizations.requireMembership(
      structure.organizationId,
      userId,
      ["OWNER", "MANAGER"],
    );
    const [linkedGame] = await this.db
      .select({ id: games.id })
      .from(games)
      .where(eq(games.blindStructureId, id))
      .limit(1);
    if (linkedGame) {
      throw new ConflictException(
        "사용 중인 블라인드 구조는 삭제할 수 없습니다.",
      );
    }
    await this.db.delete(blindStructures).where(eq(blindStructures.id, id));
    return { deleted: true };
  }

  async requireOwnedStructure(
    id: string,
    organizationId: string,
  ): Promise<{ id: string; startingStack: number }> {
    const [structure] = await this.db
      .select({
        id: blindStructures.id,
        startingStack: blindStructures.startingStack,
      })
      .from(blindStructures)
      .where(
        and(
          eq(blindStructures.id, id),
          eq(blindStructures.organizationId, organizationId),
        ),
      )
      .limit(1);
    if (!structure) {
      throw new NotFoundException("이 펍의 블라인드 구조를 찾을 수 없습니다.");
    }
    return structure;
  }

  private mapLevel(level: typeof blindLevels.$inferSelect): BlindLevel {
    return {
      id: level.id,
      position: level.position,
      type: level.type,
      durationSeconds: level.durationSeconds,
      smallBlind: level.smallBlind,
      bigBlind: level.bigBlind,
      ante: level.ante,
      label: level.label,
    };
  }
}
