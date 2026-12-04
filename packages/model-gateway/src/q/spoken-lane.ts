import type { QCapability, TurnExecutionClass } from "@capital-q/contracts";
import type { QResearchDirective } from "@capital-q/q-runtime";

/**
 * Owner voice session, 26 Nov 2026 (production logs, 10:44-10:55 UTC):
 * spoken follow-ups answered from context took 5-8 s, while spoken turns
 * that ask Q to act, to advise, or to check their own records took
 * 13-21 s. The reader read those turns correctly; what they were then
 * given was the typed analysis path:
 *
 *   - ADVICE is an analytical question kind, and ANALYSIS / DOCUMENT an
 *     analytical answer kind, so the answer was budgeted as
 *     EVIDENCE_SYNTHESIS (answerTaskClass), and that class with an
 *     ANALYSIS kind opens the deep tool loop: up to five rounds and
 *     sixteen calls within 30 s (tool-loop-budget.ts), each round a model
 *     call over the whole prompt.
 *   - Advice outside an interview is researched by default (q-core
 *     general-turn.ts, research EXPLICIT), and neither the advice lane
 *     (COMPLEX_ANALYSIS) nor the action lane (CONSEQUENTIAL_ACTION) demotes
 *     it, so the public web search started with the turn and the answer
 *     route was DEEP_ANALYSIS ("RESEARCH"): the answer waited for the web.
 *   - A question about their own records goes TARGETED_RETRIEVAL
 *     (answer-path.ts: "the ordinary dialogue budget"), yet an ANALYSIS
 *     kind still budgeted it as synthesis and opened the deep loop.
 *
 * Owner, 26 Nov 2026: "a faster path for voice turns that ask Q to act,
 * advise or check the owner's own records". A spoken answer is short and
 * shaped for the ear, so the synthesis budget and the extra rounds buy it
 * little and cost the most where a person is waiting in silence.
 *
 * The lane is chosen by code from the turn reader's reading only (its turn
 * kind, question kind, answer kinds, execution class and whether it asks
 * for the web or names someone else), never from the words. Unknown stays
 * unknown: an unread turn, a typed turn, a document, a comparison, a turn
 * that asks for the web and a question about someone else keep the full
 * path. The lane changes how much work the answer does, never what it may
 * read or say: the tools offered, every authorize step, the Context
 * Firewall, the claim and grounding checks and Prepare -> Recommend ->
 * Human Approval -> Execute are exactly the full path's.
 */
export type SpokenFastLane = "ACT" | "ADVISE" | "OWN_RECORDS";

/** Answer kinds that are deep work in their own right: never the lane. */
const DEEP_WORK_KINDS: ReadonlySet<string> = new Set([
  "COMPARISON",
  "DOCUMENT",
]);

/** Execution classes whose work is more than one source or the web. */
const WIDE_CLASSES: ReadonlySet<TurnExecutionClass> = new Set([
  "MULTI_SOURCE",
  "PUBLIC_RESEARCH",
]);

export type SpokenLaneInput = {
  readonly capability: QCapability;
  readonly spoken?: boolean | undefined;
  readonly turnUnread?: boolean | undefined;
  readonly writingDocument?: boolean | undefined;
  readonly turnKind?: string | undefined;
  readonly questionKind?: string | undefined;
  readonly answerKind?: string | undefined;
  readonly askParts?:
    readonly { readonly ask: string; readonly kind: string }[] | undefined;
  readonly executionClass?: TurnExecutionClass | undefined;
  readonly asksForWeb?: boolean | undefined;
  readonly aboutNamedOther?: boolean | undefined;
  readonly compare?: unknown;
};

/**
 * The spoken fast lane this turn takes, or null for the full path. From
 * the reading's fields only.
 */
export function spokenFastLaneOf(
  request: SpokenLaneInput,
): SpokenFastLane | null {
  if (
    request.capability !== "ANSWER" ||
    request.spoken !== true ||
    request.turnUnread === true ||
    request.writingDocument === true ||
    // No reading (FAKE mode, a failed reader): the neutral full path.
    request.turnKind === undefined ||
    request.asksForWeb === true ||
    (request.compare !== undefined && request.compare !== null)
  ) {
    return null;
  }
  const kinds = [
    request.answerKind,
    ...(request.askParts ?? []).map((part) => part.kind),
  ];
  if (kinds.some((kind) => kind !== undefined && DEEP_WORK_KINDS.has(kind))) {
    return null;
  }
  // Asked to act: an action, a hand-over, a reply to a waiting card or a
  // correction (q-core turnExecutionClassOf). The action itself still runs
  // through its own tool, authorize step and approval card.
  if (request.executionClass === "CONSEQUENTIAL_ACTION") return "ACT";
  if (
    request.turnKind !== "QUESTION_TO_Q" ||
    request.aboutNamedOther === true ||
    (request.executionClass !== undefined &&
      WIDE_CLASSES.has(request.executionClass))
  ) {
    return null;
  }
  if (request.questionKind === "ADVICE") return "ADVISE";
  if (request.questionKind === "THEIR_OWN_RECORDS") return "OWN_RECORDS";
  return null;
}

/**
 * The research directive for a turn in the spoken lane. Advice and an
 * action do not wait on a public web search started with the turn: the
 * model keeps the research tool (OFFERED) and reaches for it when the
 * question needs it, as RC3 already does for the lanes that do not go to
 * the web by themselves. A question about their own records keeps its
 * records-first directive (ONLY_IF_EMPTY), and a turn that asks for the
 * web never takes the lane at all.
 */
export function spokenLaneResearch<
  Directive extends QResearchDirective | undefined,
>(lane: SpokenFastLane | null, directive: Directive): Directive {
  if (
    directive === undefined ||
    (lane !== "ACT" && lane !== "ADVISE") ||
    directive.mode !== "EXPLICIT"
  ) {
    return directive;
  }
  return { ...directive, mode: "OFFERED" };
}

/** The turn's research directive after the spoken lane (above). */
export function spokenResearchFor<
  Directive extends QResearchDirective | undefined,
>(request: SpokenLaneInput, directive: Directive): Directive {
  return spokenLaneResearch(spokenFastLaneOf(request), directive);
}
