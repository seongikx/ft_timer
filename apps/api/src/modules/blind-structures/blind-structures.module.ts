import { Module } from "@nestjs/common";

import { OrganizationsModule } from "../organizations/organizations.module.js";
import { RealtimeModule } from "../realtime/realtime.module.js";
import { BlindStructuresController } from "./blind-structures.controller.js";
import { BlindStructuresService } from "./blind-structures.service.js";

@Module({
  imports: [OrganizationsModule, RealtimeModule],
  controllers: [BlindStructuresController],
  providers: [BlindStructuresService],
  exports: [BlindStructuresService],
})
export class BlindStructuresModule {}
