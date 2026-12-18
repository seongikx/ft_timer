import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
} from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { z } from "zod";

import { Public } from "../../common/auth/public.decorator.js";
import { ZodValidationPipe } from "../../common/validation/zod-validation.pipe.js";
import { GamesService } from "../games/games.service.js";

const reconcileSchema = z.object({
  expectedRevision: z.number().int().nonnegative(),
});

@ApiTags("displays")
@Controller()
export class DisplaysController {
  constructor(private readonly games: GamesService) {}

  @Public()
  @Get("display-games/:gameId")
  @ApiOperation({ summary: "공개 display URL용 게임 snapshot" })
  getDisplayGame(@Param("gameId", ParseUUIDPipe) gameId: string) {
    return this.games.getDisplaySnapshot(gameId);
  }

  @Public()
  @Post("display-games/:gameId/reconcile")
  @ApiOperation({ summary: "display에서 만료된 레벨 진행" })
  reconcileDisplayGame(
    @Param("gameId", ParseUUIDPipe) gameId: string,
    @Body(new ZodValidationPipe(reconcileSchema))
    input: z.infer<typeof reconcileSchema>,
  ) {
    return this.games.reconcileForDisplay(gameId, input.expectedRevision);
  }
}
