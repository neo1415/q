import { describe, expect, it, vi } from "vitest";

import { CorrelationIdSchema } from "@capital-q/contracts";
import { ActorContextSchema } from "@capital-q/security";

import {
  discoverMandateChoice,
  startDiscoverWithMandateSoFar,
} from "../src/application/start-discover.js";
import { InvestorOrganisationIdSchema } from "../src/contracts/index.js";
import type { InvestorMandateSummary } from "../src/contracts/mandate.js";

/**
 * "Show me companies now" (owner 2026-10-28), moved from the web's
 * mandate-actions.ts (2026-12-04): no ACTIVE mandate and exactly one
 * DRAFT activates that draft; anything else changes nothing.
 */

const actor = ActorContextSchema.parse({
  userId: "b0000000-0000-4000-8000-000000000001",
  tenantId: "c0000000-0000-4000-8000-000000000001",
  organisationId: "d0000000-0000-4000-8000-000000000001",
  membershipId: "e0000000-0000-4000-8000-000000000001",
  actorType: "HUMAN",
});
const ORG = InvestorOrganisationIdSchema.parse(
  "f0000000-0000-4000-8000-000000000001",
);
const correlationId = CorrelationIdSchema.parse(
  "cor_00000000-0000-4000-8000-000000000001",
);

const mandate = (
  id: string,
  status: InvestorMandateSummary["status"],
  version = 3,
) => ({ id, status, version }) as unknown as InvestorMandateSummary;

const ACTIVE = mandate("a1000000-0000-4000-8000-000000000001", "ACTIVE");
const DRAFT = mandate("a1000000-0000-4000-8000-000000000002", "DRAFT", 7);
const OTHER_DRAFT = mandate("a1000000-0000-4000-8000-000000000003", "DRAFT");

function service(state: {
  readonly active: readonly InvestorMandateSummary[];
  readonly drafts: readonly InvestorMandateSummary[];
}) {
  const listInvestorMandates = vi.fn(
    (query: { readonly status?: string; readonly limit?: number }) =>
      Promise.resolve({
        items: (query.status === "ACTIVE" ? state.active : state.drafts).slice(
          0,
          query.limit,
        ),
        nextCursor: undefined,
      }),
  );
  const activateInvestorMandate = vi.fn((command: { mandateId: string }) =>
    Promise.resolve({ id: command.mandateId }),
  );
  return {
    listInvestorMandates,
    activateInvestorMandate,
  } as unknown as Parameters<typeof startDiscoverWithMandateSoFar>[0] & {
    readonly listInvestorMandates: typeof listInvestorMandates;
    readonly activateInvestorMandate: typeof activateInvestorMandate;
  };
}

const command = { actor, investorOrganisationId: ORG, correlationId };

describe("discoverMandateChoice", () => {
  it("an active mandate wins: nothing to switch on", () => {
    expect(discoverMandateChoice([ACTIVE], [DRAFT])).toEqual({
      kind: "ALREADY_ACTIVE",
      mandate: ACTIVE,
    });
  });
  it("exactly one draft and none active: activate it", () => {
    expect(discoverMandateChoice([], [DRAFT])).toEqual({
      kind: "ACTIVATE",
      mandate: DRAFT,
    });
  });
  it("no draft, or several: nothing changes, and why", () => {
    expect(discoverMandateChoice([], [])).toEqual({ kind: "NO_DRAFT" });
    expect(discoverMandateChoice([], [DRAFT, OTHER_DRAFT])).toEqual({
      kind: "SEVERAL_DRAFTS",
    });
  });
});

describe("startDiscoverWithMandateSoFar", () => {
  it("activates the single draft at the version it read, as the actor", async () => {
    const investors = service({ active: [], drafts: [DRAFT] });
    await expect(
      startDiscoverWithMandateSoFar(investors, command),
    ).resolves.toEqual({ outcome: "ACTIVATED", mandateId: DRAFT.id });
    expect(investors.activateInvestorMandate).toHaveBeenCalledWith({
      actor,
      investorOrganisationId: ORG,
      mandateId: DRAFT.id,
      input: { expectedVersion: 7 },
      correlationId,
    });
  });

  it("with an active mandate, reads no drafts and changes nothing", async () => {
    const investors = service({ active: [ACTIVE], drafts: [DRAFT] });
    await expect(
      startDiscoverWithMandateSoFar(investors, command),
    ).resolves.toEqual({ outcome: "ALREADY_ACTIVE", mandateId: ACTIVE.id });
    expect(investors.listInvestorMandates).toHaveBeenCalledTimes(1);
    expect(investors.activateInvestorMandate).not.toHaveBeenCalled();
  });

  it("several drafts: which one is theirs to say; nothing is activated", async () => {
    const investors = service({ active: [], drafts: [DRAFT, OTHER_DRAFT] });
    await expect(
      startDiscoverWithMandateSoFar(investors, command),
    ).resolves.toEqual({ outcome: "SEVERAL_DRAFTS", mandateId: null });
    expect(investors.activateInvestorMandate).not.toHaveBeenCalled();
  });

  it("no mandate at all: nothing is created or activated", async () => {
    const investors = service({ active: [], drafts: [] });
    await expect(
      startDiscoverWithMandateSoFar(investors, command),
    ).resolves.toEqual({ outcome: "NO_DRAFT", mandateId: null });
    expect(investors.activateInvestorMandate).not.toHaveBeenCalled();
  });

  it("a refusal from the service (not their organisation) is not swallowed", async () => {
    const investors = service({ active: [], drafts: [] });
    investors.listInvestorMandates.mockRejectedValueOnce(
      new Error("not found"),
    );
    await expect(
      startDiscoverWithMandateSoFar(investors, command),
    ).rejects.toThrow("not found");
  });
});
