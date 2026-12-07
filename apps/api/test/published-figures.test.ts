import { describe, expect, it } from "vitest";

import { ActorContextSchema } from "@capital-q/security";

import { createPublishedFiguresReader } from "../src/published-figures.js";

/**
 * ADR 0083: an investor reads a company's published figures only after
 * authorization resolved on the server: they are an investor, Disclosure
 * lets them view the company, and the relationship is their own (from
 * their membership, never the request).
 */

const actor = ActorContextSchema.parse({
  userId: "b0000000-0000-4000-8000-000000000001",
  tenantId: "c0000000-0000-4000-8000-000000000001",
  organisationId: "d0000000-0000-4000-8000-000000000001",
  membershipId: "e0000000-0000-4000-8000-000000000001",
  actorType: "HUMAN",
});
const COMPANY = "a0000000-0000-4000-8000-000000000001";
const INVESTOR = "f1000000-0000-4000-8000-000000000001";
const RELATIONSHIP = "f0000000-0000-4000-8000-000000000001";

function reader(options: {
  readonly investor: string | null;
  readonly canView: boolean;
  readonly relationship: string | null;
}) {
  const reads: { companyId: string; relationshipId: string | null }[] = [];
  const read = createPublishedFiguresReader({
    canView: () => Promise.resolve(options.canView),
    investorOrganisationOf: () => Promise.resolve(options.investor),
    relationshipIdOf: (companyId, investorOrganisationId) =>
      Promise.resolve(
        companyId === COMPANY && investorOrganisationId === INVESTOR
          ? options.relationship
          : null,
      ),
    figures: {
      listForViewer: (query) => {
        reads.push(query);
        return Promise.resolve([]);
      },
    },
  });
  return { read, reads };
}

describe("an investor's read of published figures", () => {
  it("passes only their own relationship to the read", async () => {
    const { read, reads } = reader({
      investor: INVESTOR,
      canView: true,
      relationship: RELATIONSHIP,
    });
    await expect(read(actor, COMPANY)).resolves.toEqual([]);
    expect(reads).toEqual([
      { companyId: COMPANY, relationshipId: RELATIONSHIP },
    ]);
  });

  it("without a relationship, reads network figures only", async () => {
    const { read, reads } = reader({
      investor: INVESTOR,
      canView: true,
      relationship: null,
    });
    await read(actor, COMPANY);
    expect(reads).toEqual([{ companyId: COMPANY, relationshipId: null }]);
  });

  it("is not found for a company they cannot see, or a person who is not an investor", async () => {
    for (const options of [
      { investor: INVESTOR, canView: false, relationship: RELATIONSHIP },
      { investor: null, canView: true, relationship: RELATIONSHIP },
    ]) {
      const { read, reads } = reader(options);
      await expect(read(actor, COMPANY)).resolves.toBeNull();
      expect(reads).toEqual([]);
    }
  });
});
