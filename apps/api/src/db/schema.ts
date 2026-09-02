import {
  bigint,
  boolean,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
};

export const organizationRoleEnum = pgEnum("organization_role", [
  "OWNER",
  "MANAGER",
  "DEALER",
]);
export const blindLevelTypeEnum = pgEnum("blind_level_type", [
  "BLIND",
  "BREAK",
]);
export const gameStatusEnum = pgEnum("game_status", [
  "DRAFT",
  "RUNNING",
  "PAUSED",
  "FINISHED",
  "CANCELED",
]);
export const displayStatusEnum = pgEnum("display_status", [
  "PENDING",
  "PAIRED",
  "REVOKED",
  "EXPIRED",
]);

export const profiles = pgTable("profiles", {
  id: uuid("id").primaryKey(),
  email: varchar("email", { length: 320 }).notNull(),
  displayName: varchar("display_name", { length: 80 }),
  ...timestamps,
});

export const organizations = pgTable(
  "organizations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: varchar("name", { length: 80 }).notNull(),
    slug: varchar("slug", { length: 40 }).notNull(),
    timezone: varchar("timezone", { length: 60 })
      .default("Asia/Seoul")
      .notNull(),
    ownerUserId: uuid("owner_user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "restrict" }),
    ...timestamps,
  },
  (table) => [uniqueIndex("organizations_slug_unique").on(table.slug)],
);

export const memberships = pgTable(
  "memberships",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    role: organizationRoleEnum("role").notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("memberships_org_user_unique").on(
      table.organizationId,
      table.userId,
    ),
  ],
);

export const blindStructures = pgTable("blind_structures", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 80 }).notNull(),
  startingStack: integer("starting_stack").notNull(),
  isDefault: boolean("is_default").default(false).notNull(),
  ...timestamps,
});

export const blindLevels = pgTable(
  "blind_levels",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    blindStructureId: uuid("blind_structure_id")
      .notNull()
      .references(() => blindStructures.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    type: blindLevelTypeEnum("type").notNull(),
    durationSeconds: integer("duration_seconds").notNull(),
    smallBlind: integer("small_blind"),
    bigBlind: integer("big_blind"),
    ante: integer("ante"),
    label: varchar("label", { length: 60 }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("blind_levels_structure_position_unique").on(
      table.blindStructureId,
      table.position,
    ),
  ],
);

export const games = pgTable("games", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  blindStructureId: uuid("blind_structure_id")
    .notNull()
    .references(() => blindStructures.id, { onDelete: "restrict" }),
  name: varchar("name", { length: 100 }).notNull(),
  status: gameStatusEnum("status").default("DRAFT").notNull(),
  scheduledAt: timestamp("scheduled_at", { withTimezone: true }),
  initialPlayers: integer("initial_players").notNull(),
  playersRemaining: integer("players_remaining").notNull(),
  entries: integer("entries").notNull(),
  rebuys: integer("rebuys").default(0).notNull(),
  addons: integer("addons").default(0).notNull(),
  totalChips: bigint("total_chips", { mode: "number" }).notNull(),
  currentLevelIndex: integer("current_level_index").default(0).notNull(),
  phaseStartedAt: timestamp("phase_started_at", { withTimezone: true }),
  phaseEndsAt: timestamp("phase_ends_at", { withTimezone: true }),
  pausedRemainingMs: bigint("paused_remaining_ms", { mode: "number" }),
  revision: integer("revision").default(0).notNull(),
  ...timestamps,
});

export const gameEvents = pgTable(
  "game_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    gameId: uuid("game_id")
      .notNull()
      .references(() => games.id, { onDelete: "cascade" }),
    sequence: integer("sequence").notNull(),
    type: varchar("type", { length: 40 }).notNull(),
    actorUserId: uuid("actor_user_id").references(() => profiles.id, {
      onDelete: "set null",
    }),
    payload: jsonb("payload")
      .$type<Record<string, unknown>>()
      .default({})
      .notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("game_events_game_sequence_unique").on(
      table.gameId,
      table.sequence,
    ),
  ],
);

export const displaySessions = pgTable(
  "display_sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id").references(() => organizations.id, {
      onDelete: "cascade",
    }),
    gameId: uuid("game_id").references(() => games.id, {
      onDelete: "cascade",
    }),
    pairingCode: varchar("pairing_code", { length: 6 }).notNull(),
    tokenHash: text("token_hash"),
    status: displayStatusEnum("status").default("PENDING").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    pairedAt: timestamp("paired_at", { withTimezone: true }),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("display_sessions_pairing_code_unique").on(table.pairingCode),
  ],
);

export type ProfileRow = typeof profiles.$inferSelect;
export type OrganizationRow = typeof organizations.$inferSelect;
export type GameRow = typeof games.$inferSelect;
