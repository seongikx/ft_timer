import { Module } from "@nestjs/common";

import { BlindStructuresModule } from "../blind-structures/blind-structures.module.js";
import { OrganizationsModule } from "../organizations/organizations.module.js";
import { RealtimeModule } from "../realtime/realtime.module.js";
import { GamesController } from "./games.controller.js";
import { GamesService } from "./games.service.js";

@Module({
  imports: [OrganizationsModule, BlindStructuresModule, RealtimeModule],
  controllers: [GamesController],
  providers: [GamesService],
  exports: [GamesService],
})
export class GamesModule {}
