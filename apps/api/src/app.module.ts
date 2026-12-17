import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { z } from "zod";

import { AuthModule } from "./common/auth/auth.module.js";
import { DatabaseModule } from "./common/database/database.module.js";
import { BlindStructuresModule } from "./modules/blind-structures/blind-structures.module.js";
import { DisplaysModule } from "./modules/displays/displays.module.js";
import { GamesModule } from "./modules/games/games.module.js";
import { HealthModule } from "./modules/health/health.module.js";
import { OrganizationsModule } from "./modules/organizations/organizations.module.js";

const environmentSchema = z
  .object({
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
    API_PORT: z.coerce.number().int().min(1).max(65_535).default(4000),
    API_HOST: z.string().optional(),
    TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(10).default(0),
    DATABASE_URL: z.string().min(1),
    DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(50).default(10),
    DATABASE_SSL_REJECT_UNAUTHORIZED: z.enum(["true", "false"]).optional(),
    DATABASE_CA_CERT: z.string().optional(),
    CORS_ORIGIN: z.string().default("http://localhost:3000"),
    AUTH_MODE: z.enum(["development", "supabase"]).default("supabase"),
    DEV_USER_ID: z.uuid().default("00000000-0000-4000-8000-000000000001"),
    SUPABASE_URL: z.string().url().optional(),
    SUPABASE_ANON_KEY: z.string().optional(),
    SUPABASE_SERVICE_ROLE_KEY: z.string().optional(),
  })
  .superRefine((environment, context) => {
    if (
      environment.NODE_ENV === "production" &&
      environment.AUTH_MODE === "development"
    ) {
      context.addIssue({
        code: "custom",
        message: "AUTH_MODE=development cannot be used in production.",
      });
    }
    if (
      environment.AUTH_MODE === "supabase" &&
      (!environment.SUPABASE_URL || !environment.SUPABASE_ANON_KEY)
    ) {
      context.addIssue({
        code: "custom",
        message:
          "SUPABASE_URL and SUPABASE_ANON_KEY are required in supabase auth mode.",
      });
    }
  });

@Module({
  imports: [
    ConfigModule.forRoot({
      cache: true,
      envFilePath: [".env", "../../.env"],
      isGlobal: true,
      validate: (environment) => environmentSchema.parse(environment),
    }),
    AuthModule,
    DatabaseModule,
    HealthModule,
    OrganizationsModule,
    BlindStructuresModule,
    GamesModule,
    DisplaysModule,
  ],
})
export class AppModule {}
