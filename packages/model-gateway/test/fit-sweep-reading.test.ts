import { describe, expect, it } from "vitest";

import {
  fitSweepAsk,
  fitSweepAskOfReading,
  placeOfCountries,
  resolvedPlace,
  sameSweepAsk,
  type FitSweepAsk,
} from "../src/q/fit-sweep.js";

/**
 * Audit 2026-11-13 item 3 (TURN_READER v98): the fit sweep is built from
 * the reading -- set, place and count -- and the words never override it.
 * The words' cues stay only as the no-reading fallback (`fitSweepAsk`).
 */

const SHOWN = ["c-1", "c-2", "c-3"];

describe("the reading decides the set", () => {
  it("paraphrases without fit words reach the sweep only through the reading", () => {
    for (const said of [
      "who should I back in kenya",
      "Quelles entreprises au Kenya devrais-je soutenir ?",
      "¿A quién debería apoyar en Kenia?",
    ]) {
      // The words' cues find no fit question here...
      expect(fitSweepAsk(said)).toBeNull();
      // ...the reading does, with its place resolved to the country.
      expect(
        fitSweepAskOfReading({
          text: said,
          count: null,
          scope: "CANDIDATES",
          place: said.includes("Kenia") ? "Kenya" : "kenya",
        }),
      ).toEqual({
        scope: "CANDIDATES",
        place: "Kenya",
        fitAsked: true,
        count: null,
      });
    }
  });

  it("my saves, the people I'm talking to, those ones", () => {
    const of = (
      text: string,
      scope: "SAVED" | "RELATIONSHIPS" | "PREVIOUS",
    ): FitSweepAsk => fitSweepAskOfReading({ text, count: null, scope }, SHOWN);
    expect(of("how do my bookmarks look against my mandate?", "SAVED")).toEqual(
      { scope: "SAVED", place: null, fitAsked: true, count: null },
    );
    expect(
      of("how do the people I've been chatting with stack up?", "RELATIONSHIPS")
        .scope,
    ).toBe("RELATIONSHIPS");
    expect(of("and those ones?", "PREVIOUS")).toEqual({
      scope: "PREVIOUS",
      place: null,
      fitAsked: true,
      count: 3,
      within: SHOWN,
    });
  });

  it("the reading's set overrides conflicting words", () => {
    // The words' cue reads relationships; the reading says saves.
    const said = "rank my saves, not the companies I reached out to";
    expect(fitSweepAsk(said)?.scope).toBe("RELATIONSHIPS");
    expect(
      fitSweepAskOfReading({ text: said, count: null, scope: "SAVED" }, SHOWN)
        .scope,
    ).toBe("SAVED");
    // "Them" in the words never makes it the shown set when the reading
    // read their own candidates.
    expect(
      fitSweepAskOfReading(
        { text: "give me three like them", count: 3, scope: "CANDIDATES" },
        SHOWN,
      ),
    ).toEqual({ scope: "CANDIDATES", place: null, fitAsked: true, count: 3 });
  });

  it("follow-ups: 'and in Ghana?', 'just the top two'", () => {
    expect(
      fitSweepAskOfReading(
        {
          text: "and in Ghana?",
          count: null,
          scope: "CANDIDATES",
          place: "Ghana",
        },
        SHOWN,
      ),
    ).toEqual({
      scope: "CANDIDATES",
      place: "Ghana",
      fitAsked: true,
      count: null,
    });
    expect(
      fitSweepAskOfReading(
        { text: "just the top two", count: 2, scope: "PREVIOUS" },
        SHOWN,
      ),
    ).toEqual({
      scope: "PREVIOUS",
      place: null,
      fitAsked: true,
      count: 2,
      within: SHOWN,
    });
    // "Which of those are in Kenya?" narrows the shown set itself.
    expect(
      fitSweepAskOfReading(
        {
          text: "which of those are in Kenya?",
          count: null,
          scope: "PREVIOUS",
          place: "Kenya",
        },
        SHOWN,
      ).place,
    ).toBe("Kenya");
  });

  it("'those' with nothing shown is their candidates, never a guessed set", () => {
    expect(
      fitSweepAskOfReading({
        text: "rank those",
        count: null,
        scope: "PREVIOUS",
      }),
    ).toEqual({
      scope: "CANDIDATES",
      place: null,
      fitAsked: true,
      count: null,
    });
  });
});

describe("the reading decides the place", () => {
  it("resolves a country by the reference data, any case or accents", () => {
    expect(resolvedPlace("kenya")).toBe("Kenya");
    expect(resolvedPlace("  SOUTH AFRICA ")).toBe("South Africa");
    expect(resolvedPlace("cote d'ivoire")).toBe(resolvedPlace("Côte d'Ivoire"));
  });

  it("keeps a place that is not a country as named; never invents one", () => {
    // A city is not stood in for by its country.
    expect(resolvedPlace("Nairobi")).toBe("Nairobi");
    expect(resolvedPlace("")).toBeNull();
    expect(resolvedPlace(null)).toBeNull();
    expect(resolvedPlace(undefined)).toBeNull();
  });

  it("never reads a place from capitals when a reading exists", () => {
    for (const said of [
      "Which companies on Discover fit me best? In Capital Q terms",
      "Which companies in Discover fit my mandate?",
      "Which companies in Capital Q match me?",
      "Which companies in Nigeria match me?",
    ]) {
      expect(
        fitSweepAskOfReading({ text: said, count: null, scope: "CANDIDATES" })
          .place,
      ).toBeNull();
    }
  });

  it("a DISCOVER reading's one country is its place; none or several is none", () => {
    expect(placeOfCountries(["ke"])).toBe("Kenya");
    expect(placeOfCountries(["KE", "ke"])).toBe("Kenya");
    expect(placeOfCountries(["KE", "NG"])).toBeNull();
    expect(placeOfCountries([])).toBeNull();
    expect(placeOfCountries(undefined)).toBeNull();
    expect(placeOfCountries(["ZZ"])).toBeNull();
  });
});

describe("older readings and the earlier slices keep their behaviour", () => {
  it("a reading from before v98 (no scope, no place) keeps its own previous and 'those'", () => {
    expect(
      fitSweepAskOfReading(
        { text: "rank them", count: null, previous: false },
        SHOWN,
      ).scope,
    ).toBe("PREVIOUS");
    expect(
      fitSweepAskOfReading(
        { text: "the best fits", count: 2, previous: true },
        SHOWN,
      ),
    ).toEqual({
      scope: "PREVIOUS",
      place: null,
      fitAsked: true,
      count: 2,
      within: SHOWN,
    });
    // No place read: none, whatever the capitals say.
    expect(
      fitSweepAskOfReading({ text: "best fits in Kenya", count: 3 }),
    ).toEqual({ scope: "CANDIDATES", place: null, fitAsked: true, count: 3 });
  });

  it("v56 excludeShown, v88 excludeRelationships, v90 reasons, named comparison", () => {
    expect(
      fitSweepAskOfReading(
        {
          text: "three new ones in kenya",
          count: 3,
          excludeShown: true,
          scope: "CANDIDATES",
          place: "kenya",
        },
        SHOWN,
      ),
    ).toEqual({
      scope: "CANDIDATES",
      place: "Kenya",
      fitAsked: true,
      count: 3,
      exclude: SHOWN,
    });
    expect(
      fitSweepAskOfReading(
        {
          text: "the strongest fits, leaving out companies I'm talking to",
          count: 3,
          excludeRelationships: true,
          // Even a set the reading got wrong does not undo v88.
          scope: "RELATIONSHIPS",
        },
        SHOWN,
      ),
    ).toEqual({
      scope: "CANDIDATES",
      place: null,
      fitAsked: true,
      count: 3,
      excludeRelationships: true,
    });
    expect(
      fitSweepAskOfReading(
        {
          text: "why are they the strongest fits?",
          count: null,
          reasons: true,
          scope: "CANDIDATES",
        },
        SHOWN,
      ),
    ).toMatchObject({ scope: "PREVIOUS", within: SHOWN });
    expect(
      fitSweepAskOfReading(
        { text: "Nixo or Kazikit?", count: null, scope: "CANDIDATES" },
        SHOWN,
        ["n-1", "k-1"],
      ),
    ).toEqual({
      scope: "PREVIOUS",
      place: null,
      fitAsked: true,
      count: 2,
      within: ["n-1", "k-1"],
    });
  });
});

describe("negatives stay out of the sweep (no-reading fallback)", () => {
  it("a single-company question and a definition question are not a sweep", () => {
    expect(fitSweepAsk("How does this company fit my mandate?")).toBeNull();
    expect(fitSweepAsk("What does fit mean on Capital Q?")).toBeNull();
    expect(fitSweepAsk("What is a fit score?")).toBeNull();
  });

  it("'Capital Q' and 'Discover' are never a place, even in the fallback", () => {
    expect(
      fitSweepAsk("Which companies in Discover fit me?")?.place,
    ).toBeNull();
    expect(
      fitSweepAsk("Which companies on Capital Q match my mandate?")?.place,
    ).toBeNull();
  });
});

describe("a warmed sweep is kept only when it is the reading's own", () => {
  const base: FitSweepAsk = {
    scope: "CANDIDATES",
    place: "Kenya",
    fitAsked: true,
    count: 3,
  };

  it("same ask: kept", () => {
    expect(sameSweepAsk(base, { ...base, place: "kenya" })).toBe(true);
    expect(
      sameSweepAsk(
        { ...base, exclude: ["a", "b"] },
        { ...base, exclude: ["b", "a", "a"] },
      ),
    ).toBe(true);
  });

  it("any difference: replaced", () => {
    expect(sameSweepAsk(base, { ...base, place: "Nigeria" })).toBe(false);
    expect(sameSweepAsk(base, { ...base, place: null })).toBe(false);
    expect(sameSweepAsk(base, { ...base, scope: "SAVED" })).toBe(false);
    expect(sameSweepAsk(base, { ...base, count: null })).toBe(false);
    expect(sameSweepAsk(base, { ...base, fitAsked: false })).toBe(false);
    expect(sameSweepAsk(base, { ...base, exclude: ["a"] })).toBe(false);
    expect(sameSweepAsk(base, { ...base, excludeRelationships: true })).toBe(
      false,
    );
    expect(
      sameSweepAsk(
        { ...base, scope: "PREVIOUS", within: ["a", "b"] },
        { ...base, scope: "PREVIOUS", within: ["b", "a"] },
      ),
    ).toBe(false);
  });
});
