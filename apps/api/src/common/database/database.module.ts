import { Global, Inject, Module, OnApplicationShutdown } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

import * as schema from "../../db/schema.js";
import { DATABASE } from "./database.constants.js";

export type Database = NodePgDatabase<typeof schema>;

@Global()
@Module({
  providers: [
    {
      provide: Pool,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const ca = config.get<string>("DATABASE_CA_CERT");
        return new Pool({
          connectionString: config.getOrThrow<string>("DATABASE_URL"),
          max: config.get<number>("DATABASE_POOL_MAX", 10),
          ssl:
            config.get<string>("NODE_ENV") === "production"
              ? {
                  rejectUnauthorized:
                    config.get<string>("DATABASE_SSL_REJECT_UNAUTHORIZED") !==
                    "false",
                  ...(ca ? { ca } : {}),
                }
              : false,
        });
      },
    },
    {
      provide: DATABASE,
      inject: [Pool],
      useFactory: (pool: Pool) => drizzle(pool, { schema }),
    },
  ],
  exports: [DATABASE],
})
export class DatabaseModule implements OnApplicationShutdown {
  constructor(@Inject(Pool) private readonly pool: Pool) {}

  async onApplicationShutdown(): Promise<void> {
    await this.pool.end();
  }
}
