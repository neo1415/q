import { describe, expect, it } from "vitest";

import { KybViewDtoSchema, type KybDto } from "@capital-q/contracts";

import {
  kybView,
  personVerificationOptional,
  verifyNudgeState,
  verifyParts,
} from "../src/arrival/public.js";

/**
 * Mobile page loaders item 11: the verification rules `GET /v1/kyb` now
 * carries (nudge, optional, parts), ported from the web's
 * verify-you-and-organisation test so they hold where they are decided.
 */

type Standing = KybDto["standing"];

function kyb(
  organisation: Standing,
  person: Standing,
  sent: {
    readonly organisation?: "AUTO" | "PERSON";
    readonly person?: boolean;
  } = {},
): KybDto {
  return {
    standing: organisation,
    organisationName: "Nixo",
    organisationKind: "COMPANY",
    submission:
      sent.organisation === undefined
        ? null
        : {
            submissionId: "00000000-0000-4000-8000-000000000001",
            source: sent.organisation,
            legalName: null,
            registrationNumber: null,
            jurisdictionCode: null,
            registeredAddress: null,
            websiteUrl: null,
            hasDocument: false,
            status: "SUBMITTED",
            decisionReason: null,
            submittedAt: "2026-10-02T09:00:00.000Z",
            decidedAt: null,
          },
    person: {
      standing: person,
      declineReason: null,
      submission:
        sent.person === true
          ? {
              submissionId: "00000000-0000-4000-8000-000000000002",
              nameOnId: "Ada Example",
              role: "Founder",
              hasDocument: false,
              status: "SUBMITTED",
              decisionReason: null,
              submittedAt: "2026-10-02T09:00:00.000Z",
            }
          : null,
    },
  };
}

const member = (organisation: Standing, person: Standing): KybDto => {
  const base = kyb(organisation, person);
  return {
    ...base,
    person: { ...base.person, affiliation: "CONFIRMED_BY_ORGANISATION" },
  };
};

describe("verification rules on GET /v1/kyb (item 11)", () => {
  it("parts: asks for both until one is decided or sent, then only the other", () => {
    expect(verifyParts(kyb("NOT_REQUESTED", "NOT_REQUESTED"))).toEqual({
      organisation: true,
      person: true,
    });
    expect(verifyParts(kyb("VERIFIED", "PENDING"))).toEqual({
      organisation: false,
      person: true,
    });
    expect(
      verifyParts(kyb("PENDING", "VERIFIED", { organisation: "AUTO" })),
    ).toEqual({ organisation: true, person: false });
    expect(
      verifyParts(
        kyb("PENDING", "PENDING", { organisation: "PERSON", person: true }),
      ),
    ).toEqual({ organisation: false, person: false });
  });

  it("nudge: where it stands, and null once both are verified", () => {
    expect(verifyNudgeState(kyb("NOT_REQUESTED", "NOT_REQUESTED"))).toBe(
      "NOT_STARTED",
    );
    expect(
      verifyNudgeState(kyb("PENDING", "PENDING", { organisation: "AUTO" })),
    ).toBe("NEEDS_YOU");
    expect(
      verifyNudgeState(
        kyb("PENDING", "PENDING", { organisation: "PERSON", person: true }),
      ),
    ).toBe("WITH_CAPITAL_Q");
    expect(verifyNudgeState(kyb("REVOKED", "VERIFIED"))).toBe("DECLINED");
    expect(verifyNudgeState(kyb("VERIFIED", "VERIFIED"))).toBeNull();
    expect(verifyNudgeState(kyb("VERIFIED", "PENDING"))).not.toBeNull();
  });

  it("optional: a member the verified organisation confirmed is asked nothing", () => {
    expect(
      personVerificationOptional(member("VERIFIED", "NOT_REQUESTED")),
    ).toBe(true);
    expect(verifyNudgeState(member("VERIFIED", "NOT_REQUESTED"))).toBeNull();
    expect(verifyParts(member("VERIFIED", "NOT_REQUESTED")).person).toBe(true);
    expect(verifyNudgeState(member("PENDING", "NOT_REQUESTED"))).not.toBeNull();
    expect(personVerificationOptional(kyb("VERIFIED", "NOT_REQUESTED"))).toBe(
      false,
    );
  });

  it("kybView: the standing plus the three answers, valid against the contract", () => {
    const view = kybView(member("VERIFIED", "NOT_REQUESTED"));
    expect(KybViewDtoSchema.parse(view)).toEqual(view);
    expect(view).toMatchObject({
      standing: "VERIFIED",
      nudge: null,
      optional: true,
      parts: { organisation: false, person: true },
    });
    expect(kybView(kyb("PENDING", "NOT_REQUESTED"))).toMatchObject({
      nudge: "NEEDS_YOU",
      optional: false,
      parts: { organisation: true, person: true },
    });
  });
});
