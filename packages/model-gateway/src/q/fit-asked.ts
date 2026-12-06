import { readAsComparison } from "./answer-plan.js";
import { progressComparison } from "./compare-basis.js";

/**
 * Live 2026-12-06 (fictional investor Savanna, typed, C10): "tell me about
 * Ledgerfold and Watchly" -- an overview of each -- was answered with
 * "Fit against your mandate" cards. The analyst read each company's
 * computed fit to assess it, and code laid out any two fits a run read as
 * fit cards, whatever the turn asked; one company never drew cards (two
 * fits are needed), so only a turn naming two showed the defect. A
 * comparison the reading heard with no basis was likewise always weighed
 * on fit (v105 kept null as before).
 *
 * The reading decides, never the words: code lays computed fits out as
 * cards only when the reading asked about fit -- a FIT question, a FIT
 * comparison, or a comparison it heard with no basis named (as before
 * v105). An overview of several companies is not a fit question: a
 * comparison heard with no basis on a turn whose answer kind is not a
 * comparison becomes code's OVERVIEW (`withCompareBasisRead`), which,
 * like PROGRESS, reads no fit and shows no fit row, verdict or card. A
 * turn that was not read keeps the behaviour before (FAKE mode, a reader
 * that failed): there is no reading to decide.
 */

type Basis = "FIT" | "PROGRESS" | "OVERVIEW" | null | undefined;

type FitReading = {
  readonly turnKind?: string | undefined;
  readonly answerKind?: string | undefined;
  readonly askParts?:
    readonly { readonly ask: string; readonly kind: string }[] | undefined;
  readonly fitQuestion?: unknown;
  readonly compare?: { readonly basis?: Basis } | null | undefined;
};

/**
 * A comparison the reading heard with no basis, on a read turn that asks
 * no fit question and whose answer kind (or any part's) is not a
 * comparison: they asked about each company, not to weigh them.
 */
function overviewOfSeveral(request: FitReading): boolean {
  return (
    request.turnKind !== undefined &&
    request.compare !== undefined &&
    request.compare !== null &&
    (request.compare.basis ?? null) === null &&
    request.fitQuestion === undefined &&
    request.answerKind !== undefined &&
    !readAsComparison(request)
  );
}

/** The request with an overview's comparison marked OVERVIEW (no fit). */
export function withCompareBasisRead<R extends FitReading>(request: R): R {
  return overviewOfSeveral(request) && request.compare != null
    ? { ...request, compare: { ...request.compare, basis: "OVERVIEW" } }
    : request;
}

/** Whether the turn's comparison, if any, is weighed on their mandate. */
export function comparisonWeighsFit(request: FitReading): boolean {
  return !progressComparison(withCompareBasisRead(request).compare);
}

/**
 * Whether code may lay this run's computed fits out as "Fit against your
 * mandate" cards: never for a comparison that leaves fit out; for code's
 * own fit sweep of a set (`swept`, which keeps its own named-only rule),
 * a turn that was not read, or a reading that asked about fit -- never
 * for the fits the analyst read while answering something else.
 */
export function codeFitCardsAsked(request: FitReading, swept = false): boolean {
  if (!comparisonWeighsFit(request)) return false;
  if (swept || request.turnKind === undefined) return true;
  return (
    request.fitQuestion !== undefined ||
    request.compare?.basis === "FIT" ||
    readAsComparison(request)
  );
}
