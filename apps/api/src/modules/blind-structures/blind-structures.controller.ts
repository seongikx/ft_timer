import { Body, Controller, Get, Param, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import {
  createBlindStructureSchema,
  type CreateBlindStructureInput,
} from "@ft-timer/contracts";
import { z } from "zod";

import { CurrentUser } from "../../common/auth/current-user.decorator.js";
import type { AuthenticatedUser } from "../../common/auth/auth.types.js";
import { ZodValidationPipe } from "../../common/validation/zod-validation.pipe.js";
import { BlindStructuresService } from "./blind-structures.service.js";

const listQuerySchema = z.object({ organizationId: z.uuid() });

@ApiTags("blind-structures")
@ApiBearerAuth()
@Controller("blind-structures")
export class BlindStructuresController {
  constructor(private readonly structures: BlindStructuresService) {}

  @Get()
  @ApiOperation({ summary: "펍의 블라인드 구조 목록" })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(listQuerySchema))
    query: z.infer<typeof listQuerySchema>,
  ) {
    return this.structures.list(query.organizationId, user.id);
  }

  @Get(":id")
  @ApiOperation({ summary: "블라인드 구조 상세" })
  get(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.structures.getById(id, user.id);
  }

  @Post()
  @ApiOperation({ summary: "블라인드 구조 만들기" })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createBlindStructureSchema))
    input: CreateBlindStructureInput,
  ) {
    return this.structures.create(user.id, input);
  }
}
