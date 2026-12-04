import type { KybDto } from "@capital-q/contracts";
import {
  personVerificationOptional,
  verifyNudgeState,
  verifyParts,
  type VerifyParts,
} from "@capital-q/q-core/arrival";

/**
 * "Verify you and <organisation>" (founder direction 2026-10-02): one flow
 * for the person's identity and their organisation. Pure, so the form, the
 * shell item and their tests read the same answers.
 */

// The rules are q-core's (page loaders item 1: Home's starter on the Q API
// reads the same ones); the words stay here.
export { personVerificationOptional, verifyParts, type VerifyParts };

export type VerifyNudgeState =
  "NOT_STARTED" | "WITH_CAPITAL_Q" | "NEEDS_YOU" | "DECLINED";

export const VERIFY_NUDGE_WORDS: Readonly<Record<VerifyNudgeState, string>> = {
  NOT_STARTED: "Not started",
  WITH_CAPITAL_Q: "With Capital Q",
  NEEDS_YOU: "Needs something from you",
  DECLINED: "Declined — review",
};

export type VerifyNudge = {
  readonly title: string;
  readonly state: VerifyNudgeState;
};

/**
 * The shell's quiet reminder. Null once both the person and the
 * organisation are VERIFIED: it disappears by itself. Null too for a
 * member the verified organisation confirmed (personVerificationOptional).
 */
export function verifyNudge(kyb: KybDto): VerifyNudge | null {
  const state = verifyNudgeState(kyb);
  if (state === null) return null;
  return { title: verifyNudgeTitle(kyb.organisationName), state };
}

/** The reminder's words, for the organisation's name (null: none held). */
export function verifyNudgeTitle(organisationName: string | null): string {
  return `Verify you and ${organisationName ?? "your organisation"}`;
}
