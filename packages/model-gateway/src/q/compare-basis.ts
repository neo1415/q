/**
 * Live 2026-12-05 (production 9c747be44, fictional Savanna, C10): after
 * "tell me about Watchly and Ledgerfold", "which of them is further along?"
 * was answered as a mandate-fit ranking (Ledgerfold 9.2/10 first, fit
 * cards). Every comparison read each company's computed fit (fit_profile),
 * opened with code's fit verdict and laid the fits out as cards, whatever
 * the comparison weighed. How far along a company is as a business is not
 * how it fits their mandate (Readiness != Business Quality != Fit).
 *
 * TURN_READER v105 says what a comparison weighs (`compare.basis`). For
 * PROGRESS, code reads no fit, so no fit score is computed, no fit row,
 * verdict or fit card is shown, and no fit sweep runs; the table keeps the
 * company's own facts, each with its label (company-stated, from their
 * deck), and an empty cell stays "not known". FIT and null keep the
 * behaviour before v105. With no reading there is no basis: unchanged.
 */

type Compared =
  | {
      readonly basis?: "FIT" | "PROGRESS" | "OVERVIEW" | null | undefined;
    }
  | null
  | undefined;

/**
 * The comparison leaves their mandate out: PROGRESS (the reading asked how
 * far along the companies are), or OVERVIEW (code's, fit-asked.ts: a
 * comparison heard with no basis on a turn that asks about each company,
 * never to weigh them). Neither reads, shows or ranks on fit.
 */
export function progressComparison(compare: Compared): boolean {
  return compare?.basis === "PROGRESS" || compare?.basis === "OVERVIEW";
}

/** A turn whose comparison leaves fit out: never a fit set to sweep. */
export function progressComparisonAsked(request: {
  readonly compare?: Compared;
}): boolean {
  return progressComparison(request.compare);
}

/**
 * Whether the comparison is built again for the turn's own reading. As
 * before v105, when the warmed prepare built none and the reading heard
 * one; and for PROGRESS always, since a prepare warmed on the words alone
 * read and tabled each company's fit.
 */
export function comparisonRedone(
  request: { readonly compare?: Compared },
  prepared: unknown,
): boolean {
  return (
    request.compare !== undefined &&
    (prepared === null || progressComparison(request.compare))
  );
}

/**
 * Whether the comparison the prepare warmed stands for this turn. TURN_READER
 * v94: a question about their contact with these companies keeps it only
 * when a comparison was also heard. v105: never a PROGRESS one (it was
 * warmed with fit; the reading's own is built instead).
 */
export function keepsPreparedCompare(
  request: {
    readonly compare?: Compared;
    readonly contactStatusAsked?: boolean | undefined;
  },
  askedToCompare: boolean,
): boolean {
  return (
    (request.contactStatusAsked !== true || askedToCompare) &&
    !progressComparison(request.compare)
  );
}

const COMPARISON_READS = [
  { name: "get_company", key: "profile" },
  { name: "read_company_figures", key: "figures" },
  { name: "fit_profile", key: "fit" },
] as const;

/**
 * The reads a comparison makes for each company. PROGRESS leaves out the
 * computed fit: nothing about their mandate is computed for it.
 */
export function comparisonReads(
  compare: Compared,
  available: ReadonlySet<string>,
): readonly { readonly name: string; readonly key: string }[] {
  return COMPARISON_READS.filter(
    (tool) =>
      available.has(tool.name) &&
      !(progressComparison(compare) && tool.name === "fit_profile"),
  );
}

/**
 * The table rows a PROGRESS comparison shows: the company's own facts
 * only. Stage, Traction and Team stay even when every cell is empty, so
 * what is not on record is said, never dropped.
 */
export const PROGRESS_ROWS: ReadonlySet<string> = new Set([
  "What they do",
  "Stage",
  "Based in",
  "Traction",
  "Team",
]);
export const PROGRESS_ALWAYS_SHOWN: ReadonlySet<string> = new Set([
  "Stage",
  "Traction",
  "Team",
]);

/** How the answer is spoken from a PROGRESS table (the writer's fact). */
export const PROGRESS_INSTRUCTION =
  "They asked how far along each company is as a business, not how it fits their mandate. Answer from the Stage, Traction, Team and What they do rows only, each fact with its own label as given (company-stated or from their deck: never verified, never called verified). A cell that says not known is not on record for that company: say so, never fill, estimate or infer it, and never read it as being behind. Say which is further along only where those rows show it, and on what; when they do not settle it, say what each shows and what is missing. Never mention mandate fit, a fit score or a ranking, and never call either company better.";

/** How the answer is spoken from an OVERVIEW table (fit-asked.ts). */
export const OVERVIEW_INSTRUCTION =
  "They asked about each of these companies, not to weigh them against each other or against their mandate. Give a short overview of each in turn -- what it does, where it is based, its stage, its traction and its team -- from these rows only, each fact with its own label as given (company-stated or from their deck: never verified, never called verified). A cell that says not known is not on record for that company: say so, never fill, estimate or infer it. Never mention mandate fit, a fit score or a ranking, and never call either company better.";
