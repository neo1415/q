import { describe, expect, it } from "vitest";

import type {
  QAnswerRequest,
  QToolCallOutcome,
  QToolPort,
} from "@capital-q/q-runtime";

import { isSingleCompanyQuestion } from "../src/q/fit-sweep.js";
import {
  capitalQAsCompanyAsked,
  companyFactAskOf,
  namesOnlyCompany,
  runNamedCompanyFact,
} from "../src/q/named-company-fact.js";
import {
  capitalQCompanyAskedOf,
  capitalQSubjectOf,
  companyFactAskOfReading,
  selectedCompanyOnly,
  type SubjectReading,
} from "../src/q/subject-reading.js";

/**
 * Audit 2026-11-13 items 7 and 8: Capital Q platform vs company, the
 * on-screen subject, and a one-fact company answer are decided by the
 * reading (TURN_READER v100 `capitalQ`, `factAspect`, with `namedOther`,
 * `answerKind` and the bound references). The word rules decide only when
 * the turn was not read, and then exactly as before. Fakes only.
 */

const LEDGERFOLD = "5e1d0e55-0000-4000-8000-000000000001";
const SILO = "5e1d0e55-0000-4000-8000-000000000002";

const read = (extra: Partial<SubjectReading> = {}): SubjectReading => ({
  turnKind: "QUESTION_TO_Q",
  ...extra,
});

const focus = (
  bound: readonly string[],
): NonNullable<QAnswerRequest["retrievalFocus"]> => ({
  ledger: {
    entities: [
      {
        ref: "E1",
        kind: "COMPANY",
        id: LEDGERFOLD,
        name: "Ledgerfold",
        firstTurn: 1,
        lastTurn: 2,
        via: ["SAID_BY_THEM"],
        of: null,
        value: null,
      },
      {
        ref: "E2",
        kind: "COMPANY",
        id: SILO,
        name: "Silo Credit",
        firstTurn: 1,
        lastTurn: 2,
        via: ["CARD"],
        of: null,
        value: null,
      },
      {
        ref: "E3",
        kind: "FIGURE",
        id: null,
        name: "loan book",
        firstTurn: 2,
        lastTurn: 2,
        via: ["SAID_BY_Q"],
        of: "E2",
        value: "$4M",
      },
    ],
    lists: [],
  },
  boundRefs: bound,
});

const company = (name: string) => ({ name, kind: "COMPANY" as const });

describe("item 8: one company fact, from the reading", () => {
  it.each([
    // Paraphrases with none of the five patterns' words.
    ["how long has Ledgerfold been around?", "FOUNDED"],
    ["Ledgerfold -- whereabouts are they?", "HEADQUARTERS"],
    ["how far along is Ledgerfold these days", "STAGE"],
    ["what's Ledgerfold's whole deal, in a line?", "WHAT"],
    // Spoken style.
    ["um so like where's uh ledgerfold actually sitting", "HEADQUARTERS"],
    // French and Spanish.
    ["Ledgerfold a été créée en quelle année ?", "FOUNDED"],
    ["¿en qué etapa está Ledgerfold?", "STAGE"],
  ] as const)(
    "%s, read %s, is that fact about the named company",
    (said, aspect) => {
      expect(
        companyFactAskOfReading(
          read({
            answerKind: "LOOKUP",
            companyFactAspect: aspect,
            namedOther: company("Ledgerfold"),
          }),
          said,
        ),
      ).toEqual({ aspect, name: "Ledgerfold" });
      // The words alone would not have found it.
      expect(companyFactAskOf(said)).toBeNull();
    },
  );

  it("a follow-up is the one company its words were bound to, by id", () => {
    const ask = companyFactAskOfReading(
      read({
        answerKind: "FOLLOW_UP",
        companyFactAspect: "FOUNDED",
        retrievalFocus: focus(["E3"]),
      }),
      "and when did they get going?",
    );
    expect(ask).toEqual({
      aspect: "FOUNDED",
      name: "Silo Credit",
      companyId: SILO,
    });
  });

  it.each<[string, Partial<SubjectReading>]>([
    [
      "any other single fact goes to the full path",
      { companyFactAspect: "OTHER" },
    ],
    ["no aspect stated", { companyFactAspect: undefined }],
    ["a judgement is not a lookup", { answerKind: "ANALYSIS" }],
    ["a comparison is not one fact", { answerKind: "COMPARISON" }],
    [
      "two parts are more than one fact",
      {
        askParts: [
          { ask: "where is Ledgerfold based?", kind: "LOOKUP" },
          { ask: "is it a fit for me?", kind: "ANALYSIS" },
        ],
      },
    ],
    [
      "a person is not a company",
      { namedOther: { name: "Ada Obi", kind: "PERSON" } },
    ],
    [
      "the platform is not a company",
      { capitalQAsked: "PLATFORM", namedOther: null },
    ],
    ["no company named or bound", { namedOther: null }],
    [
      "two bound companies are not one",
      { namedOther: null, retrievalFocus: focus(["E1", "E2"]) },
    ],
  ])("%s: nothing by code", (_why, extra) => {
    expect(
      companyFactAskOfReading(
        read({
          answerKind: "LOOKUP",
          companyFactAspect: "STAGE",
          namedOther: company("Ledgerfold"),
          ...extra,
        }),
        // The words alone would have answered: the reading overrules them.
        "what stage is Ledgerfold at?",
      ),
    ).toBeNull();
  });

  it("with no reading, the words decide exactly as before", () => {
    for (const said of [
      "what stage is Ledgerfold at?",
      "where is Ledgerfold based?",
      "when was Ledgerfold founded?",
      "what does Ledgerfold do?",
      "how long has Ledgerfold been around?",
      "what stage is it at?",
    ]) {
      expect(companyFactAskOfReading({}, said)).toEqual(companyFactAskOf(said));
    }
  });

  it("a bound record is answered only when the exact match is that record", async () => {
    const asked: string[] = [];
    const outcome = (
      name: string,
      data: Record<string, unknown>,
    ): QToolCallOutcome => ({
      callId: name,
      toolName: name,
      toolVersion: 1,
      classification: "READ_ONLY",
      status: "SUCCEEDED",
      failureCode: null,
      sensitivity: "NETWORK_VISIBLE",
      result: { ok: true, data },
      latencyMs: 1,
    });
    const tools: Pick<QToolPort, "execute"> = {
      execute: (proposal) => {
        asked.push(proposal.name);
        return Promise.resolve(
          proposal.name === "search_companies"
            ? outcome("company.search", {
                items: [{ companyId: SILO, canonicalName: "Silo Credit" }],
              })
            : outcome("company.get", {
                companyId: SILO,
                canonicalName: "Silo Credit",
                foundedDate: "2021-01-01",
              }),
        );
      },
    };
    const run = (companyId: string) =>
      runNamedCompanyFact({
        ask: { aspect: "FOUNDED", name: "Silo Credit", companyId },
        tools,
        context: {} as Parameters<typeof runNamedCompanyFact>[0]["context"],
        available: new Set(["search_companies", "get_company"]),
      });
    expect((await run(SILO))?.text).toContain("2021");
    asked.length = 0;
    // A namesake the reading did not bind is never answered.
    expect(await run(LEDGERFOLD)).toBeNull();
    expect(asked).toEqual(["search_companies"]);
  });
});

describe("item 7: Capital Q, the platform or the company, from the reading", () => {
  const investor = { investorSide: true, onboarding: false };

  it.each([
    "is the Capital Q team any good, and how much are they after?",
    "parlez-moi de Capital Q comme investissement",
    "¿cuánto factura Capital Q?",
  ])("%s, read COMPANY, looks the company up", (text) => {
    expect(
      capitalQCompanyAskedOf(read({ capitalQAsked: "COMPANY" }), {
        text,
        ...investor,
      }),
    ).toBe(true);
  });

  it("a reading overrules the platform words, both ways", () => {
    // PLATFORM_USE words ("use", "app") but read as the company.
    const said = "how do they use the money in the Capital Q app round?";
    expect(capitalQAsCompanyAsked({ text: said, ...investor })).toBe(false);
    expect(
      capitalQCompanyAskedOf(read({ capitalQAsked: "COMPANY" }), {
        text: said,
        ...investor,
      }),
    ).toBe(true);
    // No platform words, but read as the product they use.
    const plain = "Tell me about Capital Q";
    expect(capitalQAsCompanyAsked({ text: plain, ...investor })).toBe(true);
    expect(
      capitalQCompanyAskedOf(read({ capitalQAsked: "PLATFORM" }), {
        text: plain,
        ...investor,
      }),
    ).toBe(false);
  });

  it("a founder, onboarding, and a turn not about Capital Q read nothing", () => {
    const company = read({ capitalQAsked: "COMPANY" });
    const text = "what's Capital Q raising?";
    expect(
      capitalQCompanyAskedOf(company, {
        text,
        investorSide: false,
        onboarding: false,
      }),
    ).toBe(false);
    expect(
      capitalQCompanyAskedOf(company, {
        text,
        investorSide: true,
        onboarding: true,
      }),
    ).toBe(false);
    expect(capitalQCompanyAskedOf(read(), { text, ...investor })).toBe(false);
  });

  it("an older reading still tells the platform by its kind and the company by name", () => {
    expect(capitalQSubjectOf(read({ questionKind: "ABOUT_CAPITAL_Q" }))).toBe(
      "PLATFORM",
    );
    expect(capitalQSubjectOf(read({ namedOther: company("CapitalQ") }))).toBe(
      "COMPANY",
    );
    expect(capitalQSubjectOf(read({ namedOther: company("Ledgerfold") }))).toBe(
      null,
    );
  });

  it("with no reading, the words decide exactly as before", () => {
    for (const text of [
      "Tell me about Capital Q",
      "How does Capital Q work?",
      "Which startups on Capital Q are raising?",
    ]) {
      expect(capitalQCompanyAskedOf({}, { text, ...investor })).toBe(
        capitalQAsCompanyAsked({ text, ...investor }),
      );
    }
  });
});

describe("item 7: the company on screen, from the reading", () => {
  const selected = { companyId: LEDGERFOLD, name: "Ledgerfold" };

  it.each([
    // No "this company", no capitalised name.
    ["what keeps you up at night about them?", read()],
    [
      "et leurs marges, elles tiennent ?",
      read({ retrievalFocus: focus(["E1"]) }),
    ],
    ["y el equipo, ¿qué tal?", read({ namedOther: company("ledgerfold") })],
    ["uh so how's the cash looking", read({ answerKind: "LOOKUP" })],
  ] as const)("%s is about the selected company", (text, reading) => {
    expect(selectedCompanyOnly(reading, text, selected)).toBe(true);
  });

  it.each<[string, SubjectReading]>([
    ["another company named", read({ namedOther: company("Silo Credit") })],
    ["another company bound", read({ retrievalFocus: focus(["E3"]) })],
    ["a comparison", read({ answerKind: "COMPARISON" })],
    ["a ranked set", read({ fitQuestion: { text: "rank them", count: null } })],
    ["the platform", read({ capitalQAsked: "PLATFORM" })],
    ["Capital Q the company", read({ capitalQAsked: "COMPANY" })],
  ])("%s is not the selected company", (_why, reading) => {
    // "this company" in the words: the reading still decides.
    expect(
      selectedCompanyOnly(reading, "and for this company?", selected),
    ).toBe(false);
  });

  it("with nothing on screen, nothing is the selected company", () => {
    expect(selectedCompanyOnly(read(), "what about this company?", null)).toBe(
      false,
    );
  });

  it("with no reading, the words decide exactly as before", () => {
    for (const text of [
      "what are the main risks for this company?",
      "what are the main risks here?",
      "how does Ledgerfold compare with Silo Credit?",
      "rank these companies",
    ]) {
      expect(selectedCompanyOnly({}, text, selected)).toBe(
        isSingleCompanyQuestion(text) || namesOnlyCompany(text, "Ledgerfold"),
      );
      expect(selectedCompanyOnly({}, text, null)).toBe(
        isSingleCompanyQuestion(text),
      );
    }
  });
});
