import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import {
  createGameSchema,
  gameCommandSchema,
  type CreateGameInput,
  type GameCommandInput,
} from "@ft-timer/contracts";
import { z } from "zod";

import { CurrentUser } from "../../common/auth/current-user.decorator.js";
import type { AuthenticatedUser } from "../../common/auth/auth.types.js";
import { ZodValidationPipe } from "../../common/validation/zod-validation.pipe.js";
import { GamesService } from "./games.service.js";

const listQuerySchema = z.object({ organizationId: z.uuid() });
const reconcileSchema = z.object({
  expectedRevision: z.number().int().nonnegative(),
});

@ApiTags("games")
@ApiBearerAuth()
@Controller("games")
export class GamesController {
  constructor(private readonly games: GamesService) {}

  @Get()
  @ApiOperation({ summary: "펍의 게임 목록" })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(listQuerySchema))
    query: z.infer<typeof listQuerySchema>,
  ) {
    return this.games.list(query.organizationId, user.id);
  }

  @Get(":id")
  @ApiOperation({ summary: "게임의 현재 snapshot" })
  get(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.games.getById(id, user.id);
  }

  @Post()
  @ApiOperation({ summary: "게임 만들기" })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createGameSchema)) input: CreateGameInput,
  ) {
    return this.games.create(user.id, input);
  }

  @Post(":id/commands")
  @ApiOperation({ summary: "게임 상태 변경 명령" })
  command(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(gameCommandSchema)) command: GameCommandInput,
  ) {
    return this.games.command(id, user.id, command);
  }

  @Post(":id/reconcile")
  @ApiOperation({ summary: "만료된 블라인드 레벨 진행" })
  reconcile(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(reconcileSchema))
    input: z.infer<typeof reconcileSchema>,
  ) {
    return this.games.reconcile(id, user.id, input.expectedRevision);
  }
}
