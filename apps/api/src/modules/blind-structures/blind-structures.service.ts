import { Inject, Injectable, NotFoundException } from "@nestjs/common";
import type {
  BlindLevel,
  BlindStructure,
  CreateBlindStructureInput,
} from "@ft-timer/contracts";
import { and, asc, eq } from "drizzle-orm";

import { DATABASE } from "../../common/database/database.constants.js";
import type { Database } from "../../common/database/database.module.js";
import { blindLevels, blindStructures } from "../../db/schema.js";
import { OrganizationsService } from "../organizations/organizations.service.js";

@Injectable()
export class BlindStructuresService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly organizations: OrganizationsService,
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

    return Promise.all(
      structures.map((structure) => this.getById(structure.id, userId)),
    );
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

    return this.getById(structureId, userId);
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
