import type { TurnReaderResult } from "@capital-q/q-core";
import {
  QSpeculationCancelledError,
  type QAnswerOutcome,
  type QAnswerRequest,
  type QResearchDirective,
} from "@capital-q/q-runtime";

import { RESEARCH_TOOLS } from "./tool-focus.js";

/**
 * Voice speculation (latency2, lead decision 2026-10-06).
 *
 * A spoken turn's answer waits on the turn reader (1.3-2.1 s) because the
 * reading decides the tools offered, whether research is allowed and some
 * of the answer's notes. Most spoken turns are a plain question to Q, so
 * the answer starts at once under a conservative default reading and the
 * reader runs beside it. When the reading comes back the turn takes the
 * path it always took; only where that path arrives at exactly the answer
 * the speculation is already writing is the speculation adopted. Anywhere
 * else it is cancelled before anything of it leaves: the answer seam holds
 * its sentences, stores nothing and runs only READ_ONLY tools until it is
 * adopted (see the model gateway's speculation gate).
 */

/**
 * HQ-1 (conversation audit §2.2): what a typed speculation is started as.
 * A quick lookup: the QUICK shape, the dialogue task class and no
 * reasoning step. Adopted only where the full reading reads exactly that.
 */
export const TYPED_SPECULATIVE_ANSWER_KIND = "LOOKUP";

/**
 * HQ-1: whether the skim leaves a typed turn to be the quick lookup the
 * speculation writes: a plain question (OTHER), nothing unclear or costly
 * to guess, nothing to write, no one named (who it is about may need a
 * lookup the speculation would not make). Anything else waits.
 */
export function typedSkimQuick(
  skimmed: {
    readonly kind: string;
    readonly subject?: unknown;
    readonly writes?: boolean | undefined;
    readonly document?: boolean | undefined;
    readonly onWeb?: boolean | undefined;
    readonly underspecified?: boolean | undefined;
    readonly costlyIfWrong?: boolean | undefined;
    readonly seeksGuidance?: boolean | undefined;
  } | null,
): boolean {
  return (
    skimmed !== null &&
    skimmed.kind === "OTHER" &&
    (skimmed.subject ?? null) === null &&
    skimmed.writes !== true &&
    skimmed.document !== true &&
    skimmed.onWeb !== true &&
    skimmed.underspecified !== true &&
    skimmed.costlyIfWrong !== true &&
    // HQ-5 follow-up: opening up what they want is discovery's, not a lookup.
    skimmed.seeksGuidance !== true
  );
}

/** The conservative default: a general question to Q, nothing else. */
export const SPECULATIVE_READING: TurnReaderResult = {
  kind: "QUESTION_TO_Q",
  confidence: "HIGH",
  transcript: "CLEAR",
  question: null,
  aboutNamedOther: false,
};

export type QSpeculationCancelReason =
  /** The turn could not be read. */
  | "UNREAD"
  /** Read as something other than a question to Q. */
  | "KIND"
  /** The reading allows or asks for research the default did not. */
  | "RESEARCH"
  /** A named tool, the research tools or a widened offer. */
  | "FOCUS"
  /** A note the default lacks: a lead, a document, a series, an action. */
  | "NOTE"
  /** The turn went another way: a decision, a hand, an action, silence. */
  | "ACTED"
  /** HQ-1, typed: the reading is not the same quick lookup (shape, work). */
  | "SHAPE";

export type QSpeculationEvent = {
  readonly runId: string;
  readonly outcome: "ADOPTED" | "CANCELLED";
  readonly reason: QSpeculationCancelReason | null;
  /** From the speculation's start to its adoption or cancellation. */
  readonly decidedAfterMs: number;
};

export type Speculation = {
  /** The request the speculative answer was started with. */
  readonly request: QAnswerRequest;
  /** Take it as the turn's answer: its held sentences go out now. */
  readonly adopt: () => Promise<QAnswerOutcome>;
  /** Drop it, unsaid and unstored. A no-op once decided. */
  readonly cancel: (reason: QSpeculationCancelReason) => void;
};

export function startSpeculation(input: {
  readonly request: QAnswerRequest;
  readonly answer: (request: QAnswerRequest) => Promise<QAnswerOutcome>;
  readonly observe: (event: QSpeculationEvent) => void;
  readonly now?: (() => number) | undefined;
}): Speculation {
  const now = input.now ?? (() => performance.now());
  const startedAt = now();
  const stop = new AbortController();
  let decide: (adopted: boolean) => void = () => undefined;
  const decided = new Promise<boolean>((resolve) => {
    decide = resolve;
  });
  const request: QAnswerRequest = {
    ...input.request,
    // Cancelling stops the model call; the person interrupting still does.
    signal:
      input.request.signal === undefined
        ? stop.signal
        : AbortSignal.any([input.request.signal, stop.signal]),
    speculation: { decided },
  };
  const outcome: Promise<QAnswerOutcome | null> = input
    .answer(request)
    .catch((error: unknown) => {
      if (error instanceof QSpeculationCancelledError) return null;
      throw error;
    });
  // Never an unhandled rejection: adopt() awaits the same promise.
  outcome.catch(() => undefined);
  let state: "PENDING" | "ADOPTED" | "CANCELLED" = "PENDING";
  const settle = (
    to: "ADOPTED" | "CANCELLED",
    reason: QSpeculationCancelReason | null,
  ) => {
    state = to;
    decide(to === "ADOPTED");
    input.observe({
      runId: request.runId,
      outcome: to,
      reason,
      decidedAfterMs: Math.round(now() - startedAt),
    });
  };
  return {
    request,
    adopt: async () => {
      if (state === "PENDING") settle("ADOPTED", null);
      const result = await outcome;
      // Only a cancelled speculation resolves to null, and an adopted one
      // was never cancelled.
      return result ?? { kind: "FAILED", diagnosticCode: "INTERNAL_ERROR" };
    },
    cancel: (reason) => {
      if (state !== "PENDING") return;
      settle("CANCELLED", reason);
      stop.abort();
    },
  };
}

/**
 * Whether the answer the turn's own path arrived at is the one the
 * speculation is writing. Null: adopt it. A reason: cancel it.
 *
 * The tool focus is compared by what it adds: a focus by area only keeps
 * the same tools within reach as the speculation's standard offer, while a
 * named tool, the research tools or a widened offer is a different answer.
 * Offering is never authority either way: every call is authorised.
 */
export function speculationMisfit(input: {
  readonly final: QAnswerRequest;
  readonly finalResearch: QResearchDirective;
  readonly ownRecords: boolean;
  readonly speculative: QAnswerRequest;
  readonly speculativeResearch: QResearchDirective;
}): QSpeculationCancelReason | null {
  const { final, speculative } = input;
  if (final.turnUnread === true) return "UNREAD";
  if (final.turnKind !== speculative.turnKind) return "KIND";
  // HQ-5: a discovery turn is code's question or code's exit, never an
  // answer written before discovery decided.
  if (final.discovery !== undefined) return "SHAPE";
  // A set named (setPlace): the speculation's tools may have opened a record.
  if (final.setPlace !== undefined) return "SHAPE";
  // HQ-1: a typed speculation was written as a quick lookup. Adopted only
  // where the reading reads exactly that: the same work and shape, so the
  // same task class, reasoning level and shape note (no part, no question
  // kind, nothing unclear). Anything else is a different answer.
  if (
    speculative.spoken !== true &&
    (final.spoken === true ||
      final.answerKind !== speculative.answerKind ||
      (final.askParts?.length ?? 0) > 0 ||
      final.questionKind !== undefined ||
      final.underspecified === true ||
      final.costlyIfWrong === true)
  ) {
    return "SHAPE";
  }
  if (
    JSON.stringify(input.finalResearch) !==
    JSON.stringify(input.speculativeResearch)
  ) {
    return "RESEARCH";
  }
  const focus = final.toolFocus;
  // The public-web tools are in every question's offer, the speculation's
  // included (web search 2026-10-06); only another tool, or a widened offer
  // other than the one the speculation started with, is a different answer.
  const otherTools =
    focus?.tools.filter((tool) => !RESEARCH_TOOLS.includes(tool)) ?? [];
  if (
    focus !== undefined &&
    (otherTools.length > 0 ||
      (focus.widen === true &&
        JSON.stringify(focus) !== JSON.stringify(speculative.toolFocus)))
  ) {
    return "FOCUS";
  }
  if (
    input.ownRecords ||
    final.leadLines !== undefined ||
    final.askedAction !== undefined ||
    final.writingDocument === true ||
    // Others' interest is withheld; the speculation wrote without that note.
    final.othersActivityAsked === true ||
    // v99: the attached-document note follows the reading's ask, which
    // the speculation wrote without (it had only the words).
    final.documentAsk !== speculative.documentAsk ||
    // v100: whether Capital Q's company record is read, which record the
    // turn is about and a one-fact answer by code all follow the reading's
    // fields, which the speculation wrote without.
    final.capitalQAsked !== speculative.capitalQAsked ||
    final.companyFactAspect !== speculative.companyFactAspect ||
    // v101: a map drawn by code and the pipeline lead follow the reading's
    // fields, which the speculation wrote without.
    JSON.stringify(final.companiesMap) !==
      JSON.stringify(speculative.companiesMap) ||
    JSON.stringify(final.pipelineSummary) !==
      JSON.stringify(speculative.pipelineSummary) ||
    // v102: inviting a colleague is answered by code from the reading.
    final.productHelp !== undefined ||
    // v104 (audit items 13, 14): a fresh read and a follow-up's subject
    // follow the reading's fields, which the speculation wrote without.
    final.wantsFresh === true ||
    (final.referenceReading?.names.length ?? 0) > 0 ||
    // Their contact with the companies meant is answered by code (v94).
    final.contactStatusAsked === true ||
    final.questionSequence !== undefined ||
    final.questionKind === "ADVICE" ||
    final.questionKind === "THEIR_OWN_RECORDS" ||
    // The real reading may require a lookup the speculative subject lacked.
    (final.aboutNamedOther === true) !==
      (speculative.aboutNamedOther === true) ||
    // A fit question is answered from the computed fit, by code.
    final.fitQuestion !== undefined ||
    // v105: what a comparison weighs follows the reading, which the
    // speculation wrote without (a PROGRESS one reads and shows no fit).
    (final.compare?.basis ?? null) !== (speculative.compare?.basis ?? null) ||
    // Audit item 9: the companies the reading means decide which named
    // reads reach the answer; the speculation wrote with others or none.
    companiesMeant(final) !== companiesMeant(speculative) ||
    // Items 15, 16: a yes by reading decides arrival replies and deferred
    // work, which the speculation wrote without.
    final.acceptsOffer === true ||
    final.discoverCompanies !== undefined ||
    JSON.stringify(final.capabilities) !==
      JSON.stringify(speculative.capabilities)
  ) {
    return "NOTE";
  }
  return null;
}

/** The companies a request's reading means, by name and bound record. */
function companiesMeant(request: QAnswerRequest): string {
  return JSON.stringify([
    request.namedOther?.name ?? null,
    request.compare?.names ?? [],
    request.referenceReading?.names ?? [],
    request.retrievalFocus?.boundRefs ?? [],
  ]);
}

/** A reading that cannot end in the speculation's answer, known at once. */
export function readingMisfit(
  read: {
    readonly kind: string;
    readonly addressedToQ?: boolean | undefined;
    readonly earlierNotForQ?: boolean | undefined;
    readonly saveToOwnProfile?: boolean | undefined;
    readonly tool?: unknown;
    readonly handOver?: unknown;
    readonly teamJob?: boolean | undefined;
    readonly meetingPrep?: unknown;
    readonly appAction?: unknown;
    readonly askedAction?: string | null | undefined;
    /** Their own work board (reader boardAsk): answered by its own branch. */
    readonly boardAsk?: string | null | undefined;
    readonly reference?:
      | { readonly open: unknown; readonly retryLast: boolean }
      | null
      | undefined;
  } | null,
): QSpeculationCancelReason | null {
  if (read === null) return "UNREAD";
  if (read.kind !== SPECULATIVE_READING.kind) return "KIND";
  if (
    read.addressedToQ === false ||
    read.earlierNotForQ === true ||
    read.saveToOwnProfile === true ||
    (read.tool ?? null) !== null ||
    (read.handOver ?? null) !== null ||
    // QA QO-32 (2026-10-23): a call to prepare ("Prep me for a call with
    // Zino") or a team job is answered by its own branch; left running,
    // the speculative analyst answer was spoken first ("I'll play Zino
    // Aviation" over an older list) and the prep landed after the next
    // turn. Cancelled the moment the reading says so.
    read.teamJob === true ||
    (read.meetingPrep ?? null) !== null ||
    (read.appAction ?? null) !== null ||
    (read.askedAction ?? null) !== null ||
    // F-76: "what's on my board?" spoken got the approvals list from the
    // speculative answer; the board branch answers it.
    (read.boardAsk ?? null) !== null ||
    (read.reference?.open ?? null) !== null ||
    read.reference?.retryLast === true
  ) {
    return "ACTED";
  }
  return null;
}
