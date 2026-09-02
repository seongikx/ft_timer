import { Module } from "@nestjs/common";

import { GamesModule } from "../games/games.module.js";
import { DisplaysController } from "./displays.controller.js";

@Module({
  imports: [GamesModule],
  controllers: [DisplaysController],
})
export class DisplaysModule {}
