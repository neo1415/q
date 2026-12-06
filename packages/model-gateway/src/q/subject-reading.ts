import type { QAnswerRequest, QRetrievalFocus } from "@capital-q/q-runtime";

import { isSingleCompanyQuestion } from "./fit-sweep.js";
import {
  capitalQAsCompanyAsked,
  companyFactAskOf,
  nameKey,
  namesOnlyCompany,
  type CompanyFactAsk,
} from "./named-company-fact.js";

/**
 * Audit 2026-11-13 items 7 and 8: which company a turn is about -- Capital Q
 * the product or the company, the record on screen or another -- and
 * whether it asks for one basic fact, decided from the turn's reading
 * (TURN_READER v100 `capitalQ` and `factAspect`, with `namedOther`,
 * `answerKind` and the references bound in `retrievalFocus`).
 *
 * The word rules (`capitalQAsCompanyAsked`'s PLATFORM_USE,
 * `isSingleCompanyQuestion`, `namesOnlyCompany`, `companyFactAskOf`) are
 * kept unchanged and used ONLY when the turn has no reading at all
 * (`turnKind` absent: FAKE mode, an unread turn). They are never widened
 * and never override a reading. A speculative answer carries a default
 * reading without these fields; `speculationMisfit` rejects it whenever the
 * final reading's v100 fields differ, so nothing it decided survives.
 *
 * Nothing here grants access: a company is still found by authorised exact
 * search and read through get_company under the plan.
 */
export type SubjectReading = Pick<
  QAnswerRequest,
  | "turnKind"
  | "capitalQAsked"
  | "companyFactAspect"
  | "questionKind"
  | "namedOther"
  | "answerKind"
  | "askParts"
  | "fitQuestion"
  | "retrievalFocus"
>;

const CAPITAL_Q_KEY = nameKey("Capital Q");

const wasRead = (reading: SubjectReading): boolean =>
  reading.turnKind !== undefined;

/** The same company by name: equal, or one a 4+ character prefix of the other. */
export function sameCompanyName(a: string, b: string): boolean {
  const left = nameKey(a);
  const right = nameKey(b);
  return (
    left === right ||
    (Math.min(left.length, right.length) >= 4 &&
      (left.startsWith(right) || right.startsWith(left)))
  );
}

/**
 * Whether the reading is about Capital Q, and as what. v100's own field
 * when stated; an older reading still tells PLATFORM by its question kind
 * (ABOUT_CAPITAL_Q) and COMPANY by naming Capital Q as the company.
 */
export function capitalQSubjectOf(
  reading: SubjectReading,
): "PLATFORM" | "COMPANY" | null {
  if (reading.capitalQAsked !== undefined) return reading.capitalQAsked;
  if (reading.questionKind === "ABOUT_CAPITAL_Q") return "PLATFORM";
  return reading.namedOther?.kind === "COMPANY" &&
    nameKey(reading.namedOther.name) === CAPITAL_Q_KEY
    ? "COMPANY"
    : null;
}

/**
 * Item 7: an investor asking about Capital Q the company (its round, its
 * traction) has its company record looked up, as any company's; a question
 * about using the platform keeps the platform reading. From the reading;
 * the PLATFORM_USE words only when the turn was not read.
 */
export function capitalQCompanyAskedOf(
  reading: SubjectReading,
  input: {
    readonly text: string;
    readonly investorSide: boolean;
    readonly onboarding: boolean;
  },
): boolean {
  if (!wasRead(reading)) return capitalQAsCompanyAsked(input);
  return (
    input.investorSide &&
    !input.onboarding &&
    capitalQSubjectOf(reading) === "COMPANY"
  );
}

/**
 * Item 7: the turn is about the company on screen and no other -- it names
 * no other company, binds no other company's record, is not a comparison,
 * a ranked set or a question about the platform. From the reading; the
 * "this company" and capitalised-name rules only when the turn was not read.
 */
export function selectedCompanyOnly(
  reading: SubjectReading,
  text: string,
  selected: { readonly companyId: string; readonly name: string | null } | null,
): boolean {
  if (!wasRead(reading)) {
    return (
      isSingleCompanyQuestion(text) ||
      namesOnlyCompany(text, selected?.name ?? null)
    );
  }
  if (selected === null) return false;
  const capitalQ = capitalQSubjectOf(reading);
  if (capitalQ === "PLATFORM") return false;
  if (
    capitalQ === "COMPANY" &&
    (selected.name === null || nameKey(selected.name) !== CAPITAL_Q_KEY)
  ) {
    return false;
  }
  if (
    reading.answerKind === "COMPARISON" ||
    reading.fitQuestion !== undefined
  ) {
    return false;
  }
  const named = reading.namedOther;
  if (
    named?.kind === "COMPANY" &&
    (selected.name === null || !sameCompanyName(named.name, selected.name))
  ) {
    return false;
  }
  return boundCompanies(reading.retrievalFocus).every(
    (company) => company.id === selected.companyId,
  );
}

/** The companies the reader bound this turn's words to, with their names. */
function boundCompanies(
  focus: QRetrievalFocus | undefined,
): readonly { readonly id: string; readonly name: string | null }[] {
  if (focus === undefined) return [];
  const byRef = new Map(focus.ledger.entities.map((e) => [e.ref, e]));
  const out: { id: string; name: string | null }[] = [];
  for (const ref of focus.boundRefs) {
    const entity = byRef.get(ref);
    // A figure or document of a company points at that company.
    const company =
      entity?.kind === "COMPANY"
        ? entity
        : entity !== undefined && entity.of !== null
          ? byRef.get(entity.of)
          : undefined;
    if (company?.kind !== "COMPANY" || company.id === null) continue;
    if (!out.some((seen) => seen.id === company.id)) {
      out.push({ id: company.id, name: company.name });
    }
  }
  return out;
}

/**
 * Item 8: one basic declared-profile fact about one company, answered by
 * code. From the reading: a STAGE, HEADQUARTERS, FOUNDED or WHAT aspect on
 * a single lookup (or a follow-up continuing one), about the company it
 * names, or the one company its pointing words were bound to -- then that
 * record by id, so a namesake is never answered. OTHER, a heavier ask, two
 * parts, the platform or no single company: null, and the full path
 * answers. The five English patterns only when the turn was not read.
 */
export function companyFactAskOfReading(
  reading: SubjectReading,
  text: string,
): CompanyFactAsk | null {
  if (!wasRead(reading)) return companyFactAskOf(text);
  const aspect = reading.companyFactAspect;
  if (aspect === undefined || aspect === "OTHER") return null;
  if (reading.answerKind !== "LOOKUP" && reading.answerKind !== "FOLLOW_UP") {
    return null;
  }
  if ((reading.askParts?.length ?? 0) > 1) return null;
  if (capitalQSubjectOf(reading) === "PLATFORM") return null;
  const named = reading.namedOther ?? null;
  if (named !== null) {
    const name = named.name.trim();
    return named.kind === "COMPANY" && name.length >= 2
      ? { aspect, name }
      : null;
  }
  const bound = boundCompanies(reading.retrievalFocus);
  const only = bound.length === 1 ? bound[0] : undefined;
  if (only === undefined || only.name === null) return null;
  return { aspect, name: only.name, companyId: only.id };
}
