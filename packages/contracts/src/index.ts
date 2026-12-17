import { z } from "zod";

const MAX_PG_INT = 2_147_483_647;
const MAX_SAFE_CHIPS = 1_000_000_000_000;
const MAX_TIME_ADJUST_SECONDS = 86_400;

function isValidTimeZone(value: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export const organizationRoleSchema = z.enum(["OWNER", "MANAGER", "DEALER"]);
export type OrganizationRole = z.infer<typeof organizationRoleSchema>;

export const gameStatusSchema = z.enum([
  "DRAFT",
  "RUNNING",
  "PAUSED",
  "FINISHED",
  "CANCELED",
]);
export type GameStatus = z.infer<typeof gameStatusSchema>;

export const blindLevelTypeSchema = z.enum(["BLIND", "BREAK"]);
export type BlindLevelType = z.infer<typeof blindLevelTypeSchema>;

export const gameCommandTypeSchema = z.enum([
  "START",
  "PAUSE",
  "RESUME",
  "NEXT_LEVEL",
  "PREVIOUS_LEVEL",
  "ADD_ENTRY",
  "ADD_REBUY",
  "ADD_ADDON",
  "PLAYER_ELIMINATED",
  "PLAYER_REINSTATED",
  "ADJUST_CHIPS",
  "ADJUST_TIME",
  "SET_METRIC",
  "FINISH",
]);
export type GameCommandType = z.infer<typeof gameCommandTypeSchema>;

export const gameMetricSchema = z.enum([
  "reservationChipValue",
  "reservationChipCount",
  "rebuyChipValue",
  "rebuys",
  "entryChipValue",
  "totalPlayers",
  "playersRemaining",
  "entries",
  "addons",
  "totalChips",
]);
export type GameMetric = z.infer<typeof gameMetricSchema>;

export const createOrganizationSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "펍 이름을 두 글자 이상 입력해 주세요.")
    .max(80),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(40)
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      "영문 소문자, 숫자, 하이픈만 사용할 수 있습니다.",
    ),
  timezone: z
    .string()
    .trim()
    .min(1)
    .max(60)
    .refine(isValidTimeZone, "유효한 시간대를 입력해 주세요.")
    .default("Asia/Seoul"),
});
export type CreateOrganizationInput = z.infer<typeof createOrganizationSchema>;

export const blindLevelInputSchema = z
  .object({
    type: blindLevelTypeSchema,
    durationSeconds: z.number().int().min(60).max(86_400),
    smallBlind: z
      .number()
      .int()
      .nonnegative()
      .max(MAX_PG_INT)
      .nullable()
      .default(null),
    bigBlind: z
      .number()
      .int()
      .nonnegative()
      .max(MAX_PG_INT)
      .nullable()
      .default(null),
    ante: z
      .number()
      .int()
      .nonnegative()
      .max(MAX_PG_INT)
      .nullable()
      .default(null),
    label: z.string().trim().max(60).nullable().default(null),
  })
  .superRefine((level, context) => {
    if (
      level.type === "BLIND" &&
      (!level.smallBlind ||
        !level.bigBlind ||
        level.bigBlind < level.smallBlind)
    ) {
      context.addIssue({
        code: "custom",
        message: "블라인드 레벨은 유효한 스몰·빅 블라인드가 필요합니다.",
        path: [!level.smallBlind ? "smallBlind" : "bigBlind"],
      });
    }
  });
export type BlindLevelInput = z.infer<typeof blindLevelInputSchema>;

export const createBlindStructureSchema = z.object({
  organizationId: z.uuid(),
  name: z.string().trim().min(2).max(80),
  startingStack: z.number().int().min(100).max(10_000_000),
  levels: z.array(blindLevelInputSchema).min(1).max(100),
});
export type CreateBlindStructureInput = z.infer<
  typeof createBlindStructureSchema
>;

export const updateBlindStructureSchema = createBlindStructureSchema.omit({
  organizationId: true,
});
export type UpdateBlindStructureInput = z.infer<
  typeof updateBlindStructureSchema
>;

export const createGameSchema = z.object({
  organizationId: z.uuid(),
  blindStructureId: z.uuid(),
  name: z.string().trim().min(2).max(100),
  initialPlayers: z.number().int().min(2).max(10_000),
  scheduledAt: z.iso.datetime().nullable().default(null),
});
export type CreateGameInput = z.infer<typeof createGameSchema>;

export const gameCommandSchema = z
  .object({
    type: gameCommandTypeSchema,
    expectedRevision: z.number().int().nonnegative().max(MAX_PG_INT),
    amount: z
      .number()
      .int()
      .min(-MAX_SAFE_CHIPS)
      .max(MAX_SAFE_CHIPS)
      .refine((amount) => amount !== 0, "0이 아닌 값을 입력해 주세요.")
      .optional(),
    metric: gameMetricSchema.optional(),
    value: z.number().int().nonnegative().max(MAX_SAFE_CHIPS).optional(),
  })
  .superRefine((command, context) => {
    if (
      command.type === "ADJUST_TIME" &&
      command.amount !== undefined &&
      Math.abs(command.amount) > MAX_TIME_ADJUST_SECONDS
    ) {
      context.addIssue({
        code: "custom",
        message: "시간 조정은 최대 24시간(±86,400초)까지 가능합니다.",
        path: ["amount"],
      });
    }
    if (
      command.type === "SET_METRIC" &&
      command.metric !== "totalChips" &&
      command.value !== undefined &&
      command.value > MAX_PG_INT
    ) {
      context.addIssue({
        code: "custom",
        message: "허용 범위를 초과한 값입니다.",
        path: ["value"],
      });
    }
    if (
      (command.type === "ADJUST_CHIPS" || command.type === "ADJUST_TIME") &&
      command.amount === undefined
    ) {
      context.addIssue({
        code: "custom",
        message: "조정 값이 필요합니다.",
        path: ["amount"],
      });
    }
    if (
      command.type === "SET_METRIC" &&
      (command.metric === undefined || command.value === undefined)
    ) {
      context.addIssue({
        code: "custom",
        message: "변경할 운영 수치와 값이 필요합니다.",
        path: ["metric"],
      });
    }
  });
export type GameCommandInput = z.infer<typeof gameCommandSchema>;

export interface OrganizationSummary {
  id: string;
  name: string;
  slug: string;
  timezone: string;
  role: OrganizationRole;
}

export interface BlindLevel {
  id: string;
  position: number;
  type: BlindLevelType;
  durationSeconds: number;
  smallBlind: number | null;
  bigBlind: number | null;
  ante: number | null;
  label: string | null;
}

export interface BlindStructure {
  id: string;
  organizationId: string;
  name: string;
  startingStack: number;
  levels: BlindLevel[];
}

export interface GameSnapshot {
  id: string;
  organizationId: string;
  name: string;
  status: GameStatus;
  revision: number;
  currentLevelIndex: number;
  phaseStartedAt: string | null;
  phaseEndsAt: string | null;
  pausedRemainingMs: number | null;
  totalPlayers: number;
  playersRemaining: number;
  reservationChipValue: number;
  reservationChipCount: number;
  rebuyChipValue: number;
  entryChipValue: number;
  entries: number;
  rebuys: number;
  addons: number;
  totalChips: number;
  chipAverage: number;
  serverNow: string;
  structure: BlindStructure;
}

export type DisplayBlindLevel = Omit<BlindLevel, "id">;

export interface DisplayBlindStructure {
  name: string;
  startingStack: number;
  levels: DisplayBlindLevel[];
}

export type DisplayGameSnapshot = Omit<
  GameSnapshot,
  "organizationId" | "structure"
> & {
  structure: DisplayBlindStructure;
};

export interface GameRealtimeEvent {
  gameId: string;
  revision: number;
  type: string;
  serverNow: string;
  snapshot?: GameSnapshot;
}

export interface GameSummary {
  id: string;
  organizationId: string;
  name: string;
  status: GameStatus;
  revision: number;
  currentLevelIndex: number;
  playersRemaining: number;
  entries: number;
  scheduledAt: string | null;
  updatedAt: string;
}
