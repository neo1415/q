import type { HomeVerifyState, KybDto, KybViewDto } from "@capital-q/contracts";

/**
 * "Verify you and <organisation>" (founder direction 2026-10-02): one flow
 * for the person's identity and their organisation. Pure, so the web's
 * form and shell item, Home's starter and a phone read the same answers
 * (moved from the web, page loaders item 1). Wording stays with each
 * client.
 */

export type VerifyParts = {
  /** The organisation's details are still wanted from the person. */
  readonly organisation: boolean;
  /** The person's identity details are still wanted. */
  readonly person: boolean;
};

/**
 * A member of a VERIFIED organisation whose place in it the organisation
 * confirmed (an owner or admin added them, or approved their join) is not
 * asked to verify themselves (founder 2026-10-08). Their identity is still
 * its own axis -- it is not marked verified -- it is only offered as
 * optional (doc 15 §7.3: the organisation's confirmation is the
 * affiliation).
 */
export function personVerificationOptional(kyb: KybDto): boolean {
  return (
    kyb.standing === "VERIFIED" &&
    kyb.person.affiliation === "CONFIRMED_BY_ORGANISATION"
  );
}

/**
 * Which parts the form asks for. A part already verified, or whose details
 * are already with Capital Q, is left out. A request Capital Q made on its
 * own (AUTO) still asks for the organisation's own details.
 */
export function verifyParts(kyb: KybDto): VerifyParts {
  const organisationSent =
    kyb.submission?.status === "SUBMITTED" &&
    kyb.submission.source === "PERSON";
  const personSent = kyb.person.submission?.status === "SUBMITTED";
  return {
    organisation: kyb.standing !== "VERIFIED" && !organisationSent,
    person: kyb.person.standing !== "VERIFIED" && !personSent,
  };
}

/**
 * Where verification stands for the shell's quiet reminder. Null once both
 * the person and the organisation are VERIFIED, and for a member the
 * verified organisation confirmed: nothing is asked of them.
 */
export function verifyNudgeState(kyb: KybDto): HomeVerifyState | null {
  const standings = [kyb.standing, kyb.person.standing];
  if (standings.every((standing) => standing === "VERIFIED")) return null;
  if (personVerificationOptional(kyb)) return null;
  if (standings.includes("REVOKED")) return "DECLINED";
  const parts = verifyParts(kyb);
  const asked = standings.some(
    (standing) => standing === "PENDING" || standing === "EXPIRED",
  );
  if (!parts.organisation && !parts.person) return "WITH_CAPITAL_Q";
  return asked ? "NEEDS_YOU" : "NOT_STARTED";
}

/**
 * `GET /v1/kyb`'s answer (mobile page loaders, item 11): the standing plus
 * the three rules above, so no client re-derives them.
 */
export function kybView(kyb: KybDto): KybViewDto {
  return {
    ...kyb,
    nudge: verifyNudgeState(kyb),
    optional: personVerificationOptional(kyb),
    parts: verifyParts(kyb),
  };
}
