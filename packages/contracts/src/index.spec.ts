import { describe, expect, it } from "vitest";

import {
  blindLevelInputSchema,
  createOrganizationSchema,
  gameCommandSchema,
} from "./index.js";

describe("shared API contracts", () => {
  it("accepts a standard blind level", () => {
    expect(
      blindLevelInputSchema.parse({
        type: "BLIND",
        durationSeconds: 900,
        smallBlind: 100,
        bigBlind: 200,
        ante: 200,
      }),
    ).toMatchObject({ bigBlind: 200, type: "BLIND" });
  });

  it("rejects a blind level without valid blinds", () => {
    expect(() =>
      blindLevelInputSchema.parse({
        type: "BLIND",
        durationSeconds: 900,
        smallBlind: 200,
        bigBlind: 100,
      }),
    ).toThrow();
  });

  it("keeps organization slugs and game commands strict", () => {
    expect(
      createOrganizationSchema.safeParse({ name: "FT 홀덤", slug: "ft-holdem" })
        .success,
    ).toBe(true);
    expect(
      gameCommandSchema.safeParse({ type: "PAUSE", expectedRevision: -1 })
        .success,
    ).toBe(false);
  });

  it("enforces timezone, integer bounds, and time-adjust limits", () => {
    expect(
      createOrganizationSchema.safeParse({
        name: "FT 홀덤",
        slug: "ft-holdem",
        timezone: "<b>not-a-tz</b>",
      }).success,
    ).toBe(false);
    expect(
      createOrganizationSchema.safeParse({
        name: "FT 홀덤",
        slug: "ft-holdem",
        timezone:
          "America/Los_Angeles_Extra_Long_Invalid_Timezone_String_Over_Sixty",
      }).success,
    ).toBe(false);
    expect(
      blindLevelInputSchema.safeParse({
        type: "BLIND",
        durationSeconds: 900,
        smallBlind: 3_000_000_000,
        bigBlind: 4_000_000_000,
      }).success,
    ).toBe(false);
    expect(
      gameCommandSchema.safeParse({
        type: "SET_METRIC",
        expectedRevision: 0,
        metric: "entries",
        value: 3_000_000_000,
      }).success,
    ).toBe(false);
    expect(
      gameCommandSchema.safeParse({
        type: "ADJUST_TIME",
        expectedRevision: 0,
        amount: 1e15,
      }).success,
    ).toBe(false);
    expect(
      gameCommandSchema.safeParse({
        type: "ADJUST_TIME",
        expectedRevision: 0,
        amount: -60,
      }).success,
    ).toBe(true);
    expect(
      gameCommandSchema.safeParse({
        type: "ADJUST_TIME",
        expectedRevision: 0,
        amount: 60,
      }).success,
    ).toBe(true);
  });
});
