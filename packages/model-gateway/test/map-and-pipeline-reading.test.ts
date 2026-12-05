import { describe, expect, it } from "vitest";

import type {
  QAnswerRequest,
  QToolCallOutcome,
  QToolPort,
} from "@capital-q/q-runtime";

import { companiesMapAskOf, runCompaniesMap } from "../src/q/companies-map.js";
import { asksForPipelineSummary, pipelineLead } from "../src/q/early-lead.js";
import {
  companiesMapAskOfReading,
  pipelineSummaryOfReading,
  publicAskedOfReading,
  type MapAndPipelineReading,
} from "../src/q/map-and-pipeline-reading.js";

/**
 * Audit 2026-11-13 items 11 and 12: a map of companies and the pipeline
 * lead are decided from the reading (TURN_READER v101 `map` and
 * `pipelineSummary`, reaching the answer as `companiesMap` and
 * `pipelineSummary`), whatever the words; the word rules only when the turn
 * was not read, unchanged. Each reading below is what the reader is asked
 * to write for that turn; the words are chosen so today's word rules miss
 * (or wrongly match) them.
 */

const SHOWN = ["7c1d0e55-0000-4000-8000-000000000001"];

const read = (extra: Partial<QAnswerRequest> = {}): MapAndPipelineReading => ({
  turnKind: "QUESTION_TO_Q",
  ...extra,
});

const mapOf = (
  scope: NonNullable<QAnswerRequest["companiesMap"]>["scope"],
  names: readonly string[] = [],
): MapAndPipelineReading => read({ companiesMap: { scope, names } });

describe("a map of companies, by the reading (item 11)", () => {
  it("paraphrases with no map word draw the set the reading names", () => {
    const cases: readonly [
      string,
      MapAndPipelineReading,
      ReturnType<typeof companiesMapAskOf>,
    ][] = [
      [
        "where in the world are the folks I'm already talking to? plot it",
        mapOf("PIPELINE"),
        { scope: "PIPELINE", names: [] },
      ],
      [
        "um can you like show me geographically the ones I bookmarked",
        mapOf("SAVED"),
        { scope: "SAVED", names: [] },
      ],
      [
        "place my strongest fits on the globe for me",
        mapOf("BEST_FITS"),
        { scope: "BEST_FITS", names: [] },
      ],
      [
        "où se trouvent Ledgerfold et Maji Loop ? montre-le sur une carte",
        mapOf("NAMED", ["Ledgerfold", "Maji Loop"]),
        { scope: "NAMED", names: ["Ledgerfold", "Maji Loop"], orShown: false },
      ],
      [
        "¿me las ubicas en un mapa?",
        mapOf("SHOWN"),
        { scope: "PREVIOUS", names: [] },
      ],
    ];
    for (const [said, reading, ask] of cases) {
      expect(companiesMapAskOfReading(reading, said, SHOWN)).toEqual(ask);
    }
    // The words alone miss every one of these.
    expect(
      companiesMapAskOf(
        "where in the world are the folks I'm already talking to? plot it",
        SHOWN,
      ),
    ).toBeNull();
    expect(
      companiesMapAskOf("place my strongest fits on the globe for me", SHOWN),
    ).toBeNull();
  });

  it("a follow-up naming one company takes the company the reading names", () => {
    expect(
      companiesMapAskOfReading(
        read({
          companiesMap: { scope: "NAMED", names: [] },
          namedOther: { name: "Ledgerfold", kind: "COMPANY" },
        }),
        "and that one too?",
        [],
      ),
    ).toEqual({ scope: "NAMED", names: ["Ledgerfold"], orShown: false });
    // A person named is never a company to place.
    expect(
      companiesMapAskOfReading(
        read({
          companiesMap: { scope: "NAMED", names: [] },
          namedOther: { name: "Amara Okafor", kind: "PERSON" },
        }),
        "and her too?",
        [],
      ),
    ).toBeNull();
  });

  it("a reading with no map draws none, though the words ask for one", () => {
    for (const said of [
      "show me on a map where my top companies are based",
      "show me a map of where Maji Loop is in the world",
      "put them on a map",
    ]) {
      expect(companiesMapAskOf(said, SHOWN)).not.toBeNull();
      expect(companiesMapAskOfReading(read(), said, SHOWN)).toBeNull();
    }
    // SHOWN with nothing shown: the full path answers.
    expect(companiesMapAskOfReading(mapOf("SHOWN"), "and those?", [])).toBe(
      null,
    );
  });

  it("with no reading, the words decide exactly as before", () => {
    for (const said of [
      "show me on a map where my top companies are based",
      "show me a map of where Maji Loop is in the world",
      "put them on a map",
      "show me on a map where my investors are",
      "where are my top companies based?",
    ]) {
      expect(companiesMapAskOfReading({}, said, SHOWN)).toEqual(
        companiesMapAskOf(said, SHOWN),
      );
    }
  });

  it("public research is asked by the reading, the words only when unread", () => {
    const said = "look them up online and put them on a map";
    expect(publicAskedOfReading(read({ asksForWeb: true }), "sur le web")).toBe(
      true,
    );
    expect(publicAskedOfReading(read(), said)).toBe(false);
    expect(publicAskedOfReading({}, said)).toBe(true);
  });
});

describe("the pipeline lead, by the reading (item 12)", () => {
  it("paraphrases with none of the pattern's words open with the count", () => {
    const cases: readonly [string, MapAndPipelineReading][] = [
      [
        "how are things going with everyone I'm talking to?",
        read({ pipelineSummary: { period: null } }),
      ],
      [
        "so uh how're we looking with the funds overall",
        read({ pipelineSummary: { period: null } }),
      ],
      [
        "¿cómo va mi embudo de inversores este mes?",
        read({ pipelineSummary: { period: "THIS_MONTH" } }),
      ],
      [
        "fais-moi le point sur mes relations cette semaine",
        read({ pipelineSummary: { period: "THIS_WEEK" } }),
      ],
      ["and the rest of it?", read({ pipelineSummary: { period: null } })],
    ];
    for (const [said, reading] of cases) {
      expect(asksForPipelineSummary(said)).toBe(false);
      expect(pipelineSummaryOfReading(reading, said)).toEqual(
        reading.pipelineSummary,
      );
    }
  });

  it("a reading without it opens with nothing, though the words match", () => {
    for (const said of [
      "summarise my pipeline this month",
      "what's in my pipeline?",
      "Do I already have Ajopot in my pipeline?",
      "What is a sales pipeline?",
    ]) {
      expect(
        pipelineSummaryOfReading(
          read({ questionKind: "THEIR_OWN_RECORDS" }),
          said,
        ),
      ).toBeNull();
    }
  });

  it("with no reading, the words decide exactly as before, with their period", () => {
    expect(
      pipelineSummaryOfReading({}, "summarise my pipeline this month"),
    ).toEqual({ period: "THIS_MONTH" });
    expect(pipelineSummaryOfReading({}, "what's in my pipeline?")).toEqual({
      period: null,
    });
    expect(
      pipelineSummaryOfReading({}, "Do I already have Ajopot in my pipeline?"),
    ).toBeNull();
    expect(
      pipelineSummaryOfReading({}, "What is a sales pipeline?"),
    ).toBeNull();
  });
});

describe("the pipeline lead never says what the answer could contradict", () => {
  const NOW = new Date("2026-10-16T10:00:00Z");
  const row = (state: string, messagesRead = "OK", from?: string) => ({
    state,
    stateSince: "2026-10-10T00:00:00Z",
    lastMessage: from === undefined ? null : { from },
    messagesRead,
  });

  it("the reading's period decides the window, not the words", () => {
    const data = {
      relationships: [row("CONNECTED"), row("IN_DILIGENCE")],
      relationshipsRead: "OK",
    };
    expect(pipelineLead(data, "THIS_WEEK", NOW)).toContain(
      "2 changed stage this week",
    );
    expect(pipelineLead(data, null, NOW)).toBe(
      "You have 2 relationships on Capital Q: 1 in diligence and 1 connected.",
    );
  });

  it("a read that failed is unknown, never none", () => {
    expect(
      pipelineLead(
        { relationships: [], relationshipsRead: "UNAVAILABLE" },
        null,
        NOW,
      ),
    ).toBeNull();
  });

  it("who waits on them is said only when every chat was read", () => {
    const read = {
      relationships: [row("CONNECTED", "OK", "THEM"), row("CONNECTED")],
    };
    expect(pipelineLead(read, null, NOW)).toContain(
      "1 is waiting on your reply",
    );
    const unread = {
      relationships: [
        row("CONNECTED", "OK", "THEM"),
        row("CONNECTED", "UNAVAILABLE"),
      ],
    };
    expect(pipelineLead(unread, null, NOW)).not.toContain("waiting");
  });

  it("a full page is at least that many, with no counts it cannot know", () => {
    const rows = Array.from({ length: 100 }, () =>
      row("CONNECTED", "OK", "THEM"),
    );
    expect(pipelineLead({ relationships: rows }, "THIS_MONTH", NOW)).toBe(
      "You have at least 100 relationships on Capital Q.",
    );
  });
});

describe("runCompaniesMap, for the reading's sets", () => {
  const A = "7c1d0e55-0000-4000-8000-00000000000a";
  const B = "7c1d0e55-0000-4000-8000-00000000000b";
  const C = "7c1d0e55-0000-4000-8000-00000000000c";
  const PROFILES: Readonly<Record<string, readonly [string, string]>> = {
    [A]: ["Alder Pay", "KE"],
    [B]: ["Birch Health", "NG"],
    [C]: ["Cedar Grid", "GH"],
  };
  const tools = (asked: string[]): Pick<QToolPort, "execute"> => ({
    execute: (proposal) => {
      asked.push(proposal.name);
      const id = String(Reflect.get(proposal.arguments as object, "companyId"));
      const data =
        proposal.name === "list_my_relationships"
          ? {
              relationships: [
                { counterpart: { kind: "COMPANY", id: A, name: "Alder Pay" } },
                {
                  counterpart: { kind: "COMPANY", id: B, name: "Birch Health" },
                },
              ],
              saved: [{ companyId: C, name: "Cedar Grid" }],
            }
          : proposal.name === "get_company" && PROFILES[id] !== undefined
            ? {
                companyId: id,
                canonicalName: PROFILES[id][0],
                headquartersCountry: PROFILES[id][1],
                headquartersCity: null,
                currentStageCode: null,
                foundedDate: null,
                shortDescription: null,
              }
            : null;
      return Promise.resolve({
        callId: proposal.callId,
        toolName: proposal.name,
        toolVersion: 1,
        classification: "READ_ONLY",
        status: data === null ? "FAILED" : "SUCCEEDED",
        failureCode: data === null ? "NOT_FOUND" : null,
        sensitivity: "INTERNAL",
        latencyMs: 1,
        result:
          data === null
            ? { ok: false, error: { code: "NOT_FOUND" } }
            : { ok: true, data },
      } as unknown as QToolCallOutcome);
    },
  });
  const run = (
    ask: Parameters<typeof runCompaniesMap>[0]["ask"],
    asked: string[],
    shownBefore: readonly string[] = [],
  ) =>
    runCompaniesMap({
      ask,
      publicAsked: false,
      shownBefore,
      sweep: Promise.resolve(null),
      tools: tools(asked),
      context: {} as Parameters<typeof runCompaniesMap>[0]["context"],
      available: new Set([
        "search_companies",
        "get_company",
        "list_my_relationships",
      ]),
    });
  const placed = (
    drawn: Awaited<ReturnType<typeof runCompaniesMap>>,
  ): readonly (string | null)[] => {
    const map = drawn?.blocks[0];
    return map?.kind === "MAP" ? map.places.map((one) => one.countryCode) : [];
  };

  it("PIPELINE places their relationships, SAVED their saves", async () => {
    expect(placed(await run({ scope: "PIPELINE", names: [] }, []))).toEqual([
      "KE",
      "NG",
    ]);
    expect(placed(await run({ scope: "SAVED", names: [] }, []))).toEqual([
      "GH",
    ]);
  });

  it("BEST_FITS with no ranking hands back to the full path", async () => {
    expect(await run({ scope: "BEST_FITS", names: [] }, [])).toBeNull();
  });

  it("a name the reading gave that finds nothing is never replaced by the shown cards", async () => {
    const asked: string[] = [];
    expect(
      await run(
        { scope: "NAMED", names: ["Nowhere Co"], orShown: false },
        asked,
        [A],
      ),
    ).toBeNull();
    expect(asked).not.toContain("get_company");
  });
});
