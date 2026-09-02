import { Body, Controller, Get, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import {
  createOrganizationSchema,
  type CreateOrganizationInput,
} from "@ft-timer/contracts";

import { CurrentUser } from "../../common/auth/current-user.decorator.js";
import type { AuthenticatedUser } from "../../common/auth/auth.types.js";
import { ZodValidationPipe } from "../../common/validation/zod-validation.pipe.js";
import { OrganizationsService } from "./organizations.service.js";

@ApiTags("organizations")
@ApiBearerAuth()
@Controller("organizations")
export class OrganizationsController {
  constructor(private readonly organizations: OrganizationsService) {}

  @Get()
  @ApiOperation({ summary: "내 펍 목록" })
  list(@CurrentUser() user: AuthenticatedUser) {
    return this.organizations.listForUser(user.id);
  }

  @Post()
  @ApiOperation({ summary: "새 펍 만들기" })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createOrganizationSchema))
    input: CreateOrganizationInput,
  ) {
    return this.organizations.create(user, input);
  }
}

