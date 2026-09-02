import { Controller, Get } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";

import { Public } from "../../common/auth/public.decorator.js";

@ApiTags("health")
@Controller("health")
export class HealthController {
  @Public()
  @Get()
  @ApiOperation({ summary: "API 상태 확인" })
  getHealth() {
    return {
      status: "ok",
      service: "ft-timer-api",
      timestamp: new Date().toISOString(),
    };
  }
}

