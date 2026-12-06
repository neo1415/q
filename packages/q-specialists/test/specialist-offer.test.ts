import { randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import {
  PermittedContextPlanSchema,
  Q_CONTEXT_FIREWALL_POLICY_VERSION,
} from "@capital-q/contracts";
import type { ModelGateway } from "@capital-q/model-gateway";
import type { CompanyAnalystV8Result } from "@capital-q/q-core";
import { ActorContextSchema } from "@capital-q/security";

import type {
  CompanyCanonicalPort,
  CompanyEvidencePort,
  CompanyKnowledgePort,
} from "../src/company/ports.js";
import { createCompanyIntelligenceSpecialist } from "../src/company/specialist.js";
import {
  bindSpecialistOffer,
  type SpecialistOffers,
  standingSpecialistOffer,
} from "../src/company/specialist-offer.js";

/**
 * C3 (acceptance row C3, "the company specialist's answers"): the company
 * analysis records its one offer as the analyst does (COMPANY_ANALYST v30
 * `offer`, bound to a tool this run holds), or the offer's sentence is not
 * said. Removal is by the sentence the model recorded as its offer, never
 * by English words. Deterministic doubles; no live or paid call.
 */

const TENANT = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const USER = "a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1";
const ORG = "a0a0a0a0-a0a0-4a0a-8a0a-a0a0a0a0a0a0";
const COMPANY = "c0000000-0000-4000-8000-000000000001";

const actor = ActorContextSchema.parse({
  userId: USER,
  tenantId: TENANT,
  organisationId: ORG,
  membershipId: "a2a2a2a2-a2a2-4a2a-8a2a-a2a2a2a2a2a2",
  actorType: "HUMAN",
});

const OFFER = {
  said: "Want me to draft a follow-up to Savanna?",
  action: "propose_chat_message",
  request: "Draft a follow-up chat to Savanna Seed about last week's call.",
  about: null,
};
const ANSWER = `Traction grew 12% last month. ${OFFER.said}`;
const HELD: SpecialistOffers = {
  tools: [
    { name: "propose_chat_message", does: "Draft a chat message to someone." },
    { name: "get_company", does: "Read a company's profile." },
  ],
  documents: false,
};

/** v30 on: the analysis with the one offer, as the model recorded it. */
function analysed(
  offer: unknown,
  answer = ANSWER,
): CompanyAnalystV8Result & { readonly offer: unknown } {
  return {
    offer,
    answer,
    responseShape: "CONCISE",
    findings: [],
    missingEvidence: [],
    contradictions: [],
    insufficientEvidence: false,
    recommendation: null,
    clarifyingQuestions: [],
    declined: false,
    companyFindings: [],
    coverage: [],
    materialChanges: [],
    userStatements: [],
    profileUpdates: [],
    displayName: null,
    artifactRequest: null,
    actionTalk: [],
  };
}

async function investigate(
  analyst: CompanyAnalystV8Result,
  offers: SpecialistOffers | undefined,
) {
  const prompts: string[] = [];
  const gateway = {
    execute: (request: { messages: { content: string }[] }) => {
      prompts.push(...request.messages.map((message) => message.content));
      return Promise.resolve({
        providerCode: "fake",
        modelCode: "fake-model",
        routingPolicyCode: "evidence_synthesis.test",
        cost: { amount: 0, currency: "USD" },
        output: { kind: "STRUCTURED", value: analyst },
      });
    },
  } as unknown as ModelGateway;
  const canonical: CompanyCanonicalPort = {
    read: () =>
      Promise.resolve({
        facts: [
          {
            scope: "COMPANY_PROFILE",
            statement: "Canonical name: Kivu Freight. Current stage: seed.",
            truthClass: "USER_CLAIM",
            evidenceStatus: "SELF_REPORTED",
            source: "Capital Q canonical company record",
          },
        ],
        toolCalls: 1,
        available: true,
        canonicalName: "Kivu Freight",
      }),
  };
  const knowledge: CompanyKnowledgePort = {
    current: () => Promise.resolve([]),
    disputes: () => Promise.resolve([]),
    series: () => Promise.resolve([]),
    asOf: () => Promise.resolve(null),
  };
  const evidence: CompanyEvidencePort = { search: () => Promise.resolve([]) };
  const specialist = createCompanyIntelligenceSpecialist({
    gateway,
    canonical,
    knowledge,
    evidence,
    sensitivity: { kind: "DECLARED_SYNTHETIC", sensitivity: "INTERNAL" },
  });
  const runId = randomUUID();
  const result = await specialist.investigate(
    {
      company: { kind: "COMPANY", companyId: COMPANY },
      question: "How is our traction?",
      ...(offers === undefined ? {} : { offers }),
    },
    {
      actor,
      runId: runId as never,
      correlationId: "cor_test",
      capability: "ANSWER",
      plan: PermittedContextPlanSchema.parse({
        contractVersion: 1,
        policyVersion: Q_CONTEXT_FIREWALL_POLICY_VERSION,
        planId: randomUUID(),
        fingerprint: "0".repeat(64),
        runId,
        tenantId: TENANT,
        actor: { userId: USER, organisationId: ORG },
        purpose: { capability: "ANSWER", taskClass: "OWN_COMPANY_QUESTION" },
        subjects: [{ kind: "COMPANY", companyId: COMPANY }],
        scopes: [],
        denied: [],
        maxSensitivity: "CONFIDENTIAL",
        allowedLayers: [],
        combinationConstraints: [],
        evaluatedAt: "2026-12-06T10:00:00.000Z",
        revalidateAfter: "2026-12-06T10:01:00.000Z",
        revalidateOnResume: true,
      }),
      showStage: () => Promise.resolve(),
    },
  );
  return { result, prompt: prompts.join(" ") };
}

describe("C3: the company specialist records its one offer", () => {
  it("an offer bound to a tool this run holds is said and recorded, exactly", async () => {
    const { result, prompt } = await investigate(analysed(OFFER), HELD);
    expect(result.synthesis).toContain(OFFER.said);
    expect(result.offer).toEqual({
      action: OFFER.action,
      request: OFFER.request,
      said: OFFER.said,
    });
    // The model is told which tools its offer may name, by exact name.
    expect(prompt).toContain("propose_chat_message (");
    expect(prompt).toContain("Record it in offer with that exact name");
  });

  it("an offer of a tool this run does not hold is not said and not recorded", async () => {
    const offer = { ...OFFER, action: "book_meeting" };
    const { result } = await investigate(analysed(offer), HELD);
    expect(result.synthesis).toBe("Traction grew 12% last month.");
    expect(result.offer).toBeNull();
  });

  it("with no tools offered to it, no offer is said at all", async () => {
    const { result, prompt } = await investigate(analysed(OFFER), undefined);
    expect(result.synthesis).not.toContain(OFFER.said);
    expect(result.offer).toBeNull();
    expect(prompt).toContain("make no offer to do anything");
  });

  it("is removed by the sentence the model recorded, in any language, never by its words", async () => {
    const said = "¿Quieres que reserve una llamada con Savanna?";
    const offer = { ...OFFER, said, action: "book_meeting" };
    const { result } = await investigate(
      analysed(offer, `La tracción creció un 12%. ${said}`),
      HELD,
    );
    expect(result.synthesis).toBe("La tracción creció un 12%.");
    // A question the model did not record as an offer is its own to ask.
    const asked = "Which month do you mean?";
    const kept = await investigate(
      analysed(null, `Traction grew 12% last month. ${asked}`),
      HELD,
    );
    expect(kept.result.synthesis).toContain(asked);
    expect(kept.result.offer).toBeNull();
  });

  it("never binds an uncertainty vehicle, nor a message offered to settle an uncertainty (the answer path's route checks)", () => {
    const vehicles: SpecialistOffers = {
      tools: [
        ...HELD.tools,
        { name: "diligence_documents", does: "Request a document." },
      ],
      documents: false,
    };
    expect(
      bindSpecialistOffer(
        analysed({ ...OFFER, action: "diligence_documents" }),
        vehicles,
      ).kind,
    ).toBe("UNBOUND");
    expect(
      bindSpecialistOffer(
        analysed({ ...OFFER, about: "Active users are not established." }),
        HELD,
      ).kind,
    ).toBe("UNBOUND");
    expect(bindSpecialistOffer(analysed(OFFER), HELD).kind).toBe("BOUND");
  });

  it("a document offer binds only where a document writer is composed", () => {
    const document = { ...OFFER, action: "WRITE_DOCUMENT" };
    expect(bindSpecialistOffer(analysed(document), HELD).kind).toBe("UNBOUND");
    expect(
      bindSpecialistOffer(analysed(document), { ...HELD, documents: true })
        .kind,
    ).toBe("BOUND");
  });

  it("is recorded only while its sentence stands in what the person reads", () => {
    const offer = {
      action: OFFER.action,
      request: OFFER.request,
      said: OFFER.said,
    };
    expect(standingSpecialistOffer(offer, ANSWER)).toEqual(offer);
    expect(standingSpecialistOffer(offer, "Traction grew.")).toBeNull();
    expect(standingSpecialistOffer(null, ANSWER)).toBeNull();
  });
});
