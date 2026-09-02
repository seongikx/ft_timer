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
});
