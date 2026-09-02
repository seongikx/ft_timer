import { Module } from "@nestjs/common";

import { OrganizationsModule } from "../organizations/organizations.module.js";
import { BlindStructuresController } from "./blind-structures.controller.js";
import { BlindStructuresService } from "./blind-structures.service.js";

@Module({
  imports: [OrganizationsModule],
  controllers: [BlindStructuresController],
  providers: [BlindStructuresService],
  exports: [BlindStructuresService],
})
export class BlindStructuresModule {}
