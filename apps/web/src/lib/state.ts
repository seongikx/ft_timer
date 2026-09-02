"use client";

import { atomWithStorage } from "jotai/utils";

export const selectedOrganizationIdAtom = atomWithStorage<string | null>(
  "ft-blind:selected-organization",
  null,
);

export const displaySoundEnabledAtom = atomWithStorage(
  "ft-blind:display-sound",
  true,
);
