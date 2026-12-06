import { randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import type { QAnswerRequest } from "@capital-q/q-runtime";

import { dailyLaneOf } from "../src/fast-lane.js";
import { followUpFieldsOfReading } from "../src/reference-reading.js";
import { speculationMisfit } from "../src/speculation.js";

/**
 * Audit 2026-11-13 items 9, 15 and 16, the q-specialists side: the
 * reading's acceptsOffer reaches the answer request; a speculation is not
 * adopted when the companies the reading means, or a yes by reading,
 * differ; the Daily lane before the reading is one sentence of 60
 * characters or less right after Q's own Daily line.
 */

function request(extra: Partial<QAnswerRequest> = {}): QAnswerRequest {
  const runId = randomUUID();
  return {
    runId,
    tenantId: randomUUID(),
    actorUserId: randomUUID(),
    actor: {} as QAnswerRequest["actor"],
    correlationId: "cor_test",
    capability: "ANSWER",
    subjects: [],
    retrieval: { kind: "NOT_CONFIGURED" },
    turnKind: "QUESTION_TO_Q",
    plan: {
      runId,
      scopes: [],
      denied: [],
    } as unknown as QAnswerRequest["plan"],
    ...extra,
  } as QAnswerRequest;
}

const research = { allowed: false } as never;
const misfit = (final: QAnswerRequest, speculative: QAnswerRequest) =>
  speculationMisfit({
    final,
    finalResearch: research,
    ownRecords: false,
    speculative,
    speculativeResearch: research,
  });

describe("acceptsOffer reaches the answer request (items 15, 16)", () => {
  const read = (acceptsOffer: boolean, confidence = "HIGH") => ({
    references: [],
    acceptsOffer,
    confidence,
  });

  it("the reading's yes, in any words; a low-confidence reading takes nothing up", () => {
    expect(followUpFieldsOfReading(read(true), null)).toMatchObject({
      acceptsOffer: true,
    });
    expect(followUpFieldsOfReading(read(false), null)).toMatchObject({
      acceptsOffer: false,
    });
    expect(followUpFieldsOfReading(read(true, "LOW"), null)).toMatchObject({
      acceptsOffer: false,
    });
  });

  it("not read: absent, so the words decide downstream", () => {
    expect(followUpFieldsOfReading(null, null)).not.toHaveProperty(
      "acceptsOffer",
    );
  });
});

describe("speculationMisfit: what the reading means is not the speculation's (items 9, 15, 16)", () => {
  const speculative = request();

  it("a company the reading names, compares or bound is a different answer", () => {
    for (const final of [
      request({ namedOther: { name: "Ledgerfold", kind: "COMPANY" } }),
      request({ compare: { count: null, names: ["Ledgerfold", "Watchly"] } }),
      request({ referenceReading: { pointsBack: true, names: ["Watchly"] } }),
      request({
        retrievalFocus: {
          ledger: { entities: [], lists: [] },
          boundRefs: ["E1"],
        } as unknown as QAnswerRequest["retrievalFocus"],
      }),
    ]) {
      expect(misfit(final, speculative)).toBe("NOTE");
    }
  });

  it("a yes by reading is a different answer", () => {
    expect(misfit(request({ acceptsOffer: true }), speculative)).toBe("NOTE");
  });

  it("the same reading, naming no one and taking nothing up, is adopted", () => {
    expect(misfit(request({ acceptsOffer: false }), speculative)).toBeNull();
  });
});

describe("dailyLaneOf keeps only its closed set (item 15)", () => {
  const gist =
    "Lagos fintech raises a seed round. The round was led by a local fund. Want more, or shall I open it?";

  it("an exact Daily form, one short sentence, right after Q's Daily line", () => {
    expect(dailyLaneOf("give me the gist", false, gist)?.questionKind).toBe(
      "DAILY_FOLLOW_UP",
    );
    expect(
      dailyLaneOf("What's the full story?", false, gist)?.questionKind,
    ).toBe("DAILY_FOLLOW_UP");
  });

  it("longer than 60 characters, or two sentences, waits for the reading", () => {
    expect(
      dailyLaneOf(
        "okay so give me the gist of that story you mentioned a moment ago please",
        false,
        gist,
      ),
    ).toBeNull();
    expect(
      dailyLaneOf("Give me the gist. Then draft a note.", false, gist),
    ).toBeNull();
  });

  it("French, Spanish and paraphrases are never the lane: the reading decides", () => {
    for (const said of [
      "donne-moi l'essentiel",
      "dame el resumen de esa noticia",
      "what's the upshot of that piece?",
    ]) {
      expect(dailyLaneOf(said, false, gist)).toBeNull();
    }
  });
});
