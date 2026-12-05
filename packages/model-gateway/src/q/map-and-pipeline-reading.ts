import type { QAnswerRequest } from "@capital-q/q-runtime";

import {
  companiesMapAskOf,
  publicInformationAsked,
  type CompaniesMapAsk,
} from "./companies-map.js";
import {
  asksForPipelineSummary,
  pipelinePeriodOfWords,
  type PipelinePeriod,
} from "./early-lead.js";

/**
 * Audit 2026-11-13 items 11 and 12: whether a turn asks for a map of
 * companies (and which set), and whether it asks for an overview of their
 * own pipeline (and for which period), decided from the turn's reading
 * (TURN_READER v101 `map` and `pipelineSummary`, which reach the answer as
 * `companiesMap` and `pipelineSummary`; `asksForWeb` for public research).
 *
 * The word rules (`companiesMapAskOf`'s "map" with a drawing verb and its
 * capitalised names, `asksForPipelineSummary`'s English patterns, "this
 * week"/"this month", PUBLIC_ASKED) are kept unchanged and used ONLY when
 * the turn has no reading at all (`turnKind` absent: FAKE mode, an unread
 * turn). They are never widened and never override a reading. A
 * speculative answer carries a default reading without these fields;
 * `speculationMisfit` rejects it whenever the final reading's v101 fields
 * differ, so nothing it decided -- a map, or a pipeline lead said first --
 * survives a reading that says otherwise.
 *
 * Nothing here grants access: every company is still found by authorised
 * exact search or read through get_company, and the relationships through
 * list_my_relationships, under the plan.
 */
export type MapAndPipelineReading = Pick<
  QAnswerRequest,
  "turnKind" | "companiesMap" | "pipelineSummary" | "namedOther" | "asksForWeb"
>;

const wasRead = (reading: MapAndPipelineReading): boolean =>
  reading.turnKind !== undefined;

/**
 * Item 11: the map of companies asked for, and which set. From the reading:
 * NAMED (the names as said, else the company the turn names), the ones just
 * shown (only when some were), their pipeline, their saves or their best
 * fits. The words only when the turn was not read.
 */
export function companiesMapAskOfReading(
  reading: MapAndPipelineReading,
  text: string,
  shownBefore: readonly string[],
): CompaniesMapAsk | null {
  if (!wasRead(reading)) return companiesMapAskOf(text, shownBefore);
  const map = reading.companiesMap;
  if (map === undefined) return null;
  switch (map.scope) {
    case "NAMED": {
      const said = map.names.map((name) => name.trim()).filter(Boolean);
      const named =
        said.length > 0
          ? said
          : reading.namedOther?.kind === "COMPANY"
            ? [reading.namedOther.name.trim()]
            : [];
      // A reading names companies by meaning: one that matches no visible
      // company is not on the map, never replaced by the cards on screen.
      return named.length === 0
        ? null
        : { scope: "NAMED", names: named.slice(0, 10), orShown: false };
    }
    case "SHOWN":
      return shownBefore.length === 0 ? null : { scope: "PREVIOUS", names: [] };
    case "PIPELINE":
    case "SAVED":
    case "BEST_FITS":
      return { scope: map.scope, names: [] };
  }
}

/**
 * Item 11: whether they asked for public information, so a map with no
 * known location hands back to research. From the reading's asksForWeb;
 * the words only when the turn was not read.
 */
export function publicAskedOfReading(
  reading: MapAndPipelineReading,
  text: string,
): boolean {
  return wasRead(reading)
    ? reading.asksForWeb === true
    : publicInformationAsked(text);
}

/**
 * Item 12: an overview of their own pipeline, and the period it is limited
 * to. From the reading; the English patterns only when the turn was not
 * read. Null: not that ask.
 */
export function pipelineSummaryOfReading(
  reading: MapAndPipelineReading,
  text: string,
): { readonly period: PipelinePeriod | null } | null {
  if (!wasRead(reading)) {
    return asksForPipelineSummary(text)
      ? { period: pipelinePeriodOfWords(text) }
      : null;
  }
  return reading.pipelineSummary ?? null;
}
