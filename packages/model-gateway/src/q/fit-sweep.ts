import { fitScoreOutOf10, type FitCandidateSource } from "@capital-q/contracts";
import { countryOfIso, countryOfName } from "@capital-q/taxonomy/countries";
import type {
  QToolCallOutcome,
  QToolExecutionContext,
  QToolPort,
} from "@capital-q/q-runtime";

import { nameKey } from "./card-subjects.js";
import { fitsInOutcome, readFitSets, type RunFit } from "./fit-cards.js";
import { asInContact, type InContact } from "./in-contact.js";

/**
 * Fit for a set of companies, computed by code before the model is asked
 * (lead live replay 2026-10-07 of Zino's questions: "list the companies
 * reached out to… with scores, pros and cons" took 36 s and came back with
 * "I can't provide mandate scores" because the model never called the fit
 * tool; "which companies in Kenya closely match" came back with no cards).
 *
 * A question that asks how a set of companies fits (scores, fit, ranking,
 * "which … match", "pros and cons") over a set the person owns (their
 * relationships, their saves, their own candidates) is answered from the
 * platform's own deterministic fit (`fit.profile` / `fit.top_candidates`,
 * ranking-config, ADR 0052/0059), read through the same tool port the
 * model would use: the same registry, authorize step and Context Firewall
 * as Discover. It never decides a fit.
 *
 * Which set, which place and how many (audit 2026-11-13 item 3, TURN_READER
 * v98): the reading decides (`fitSweepAskOfReading`, from
 * `fitQuestion.scope`, `.place` and `.count`); words never override it. The
 * word cues below (`fitSweepAsk`) are a bounded fallback only: the warm-up
 * before the reading arrives, whose sweep is replaced by the reading's when
 * they differ (`sameSweepAsk`), and a turn that was not read at all.
 */

export type FitSweepScope =
  | "RELATIONSHIPS"
  | "SAVED"
  | "CANDIDATES"
  /** INC-1: "rank them" -- exactly the companies the last answer showed. */
  | "PREVIOUS";

/** Words that point back at the set just shown. */
const REFERS_TO_SHOWN =
  /\b(?:them|those|these|the\s+(?:same|two|three|four|five|six|seven|eight|nine|ten)(?:\s+(?:companies|ones|startups))?|each\s+of\s+them|all\s+of\s+them|that\s+list|this\s+list)\b/iu;

/** The words point back at what Q just showed ("rank them", "those two"). */
export function refersToShown(text: string): boolean {
  return REFERS_TO_SHOWN.test(text.replace(/[’]/gu, "'"));
}

export type FitSweepAsk = {
  readonly scope: FitSweepScope;
  /** A place named as a filter ("in Kenya"), as written; null for none. */
  readonly place: string | null;
  /**
   * The question is about how they fit (scores, fit, ranking, match,
   * pros and cons): the answer is the cards and a short summary. False:
   * a plain list of the set, where the cards only accompany the answer.
   */
  readonly fitAsked: boolean;
  /**
   * voice-cards: how many they asked for ("top three", "best 5"), so the
   * cards are exactly that many; null when they named no number.
   */
  readonly count: number | null;
  /**
   * INC-1: PREVIOUS only -- the canonical company ids the last answer
   * showed, in its order; the sweep scores exactly these.
   */
  readonly within?: readonly string[] | undefined;
  /**
   * CANDIDATES only (TURN_READER v56 `excludeShown`, production
   * 2026-10-17): the canonical company ids Q already showed in this
   * conversation, which they asked to see past ("three new ones", "who
   * else fits?"). The sweep leaves them out of the same deterministic
   * ranking and returns the asked count from the rest. It only removes:
   * it never adds a company to what the tools are asked to read.
   */
  readonly exclude?: readonly string[] | undefined;
  /**
   * CANDIDATES only (TURN_READER v88, owner live 14 Nov 2026, run
   * bba40261, D1): they asked for companies other than those they are
   * already in contact with. The sweep leaves every one of their own
   * relationships out of the same deterministic ranking -- it never adds
   * them, as the plain CANDIDATES set does -- and says how many it left out.
   */
  readonly excludeRelationships?: boolean | undefined;
};

const COUNT_WORDS: Readonly<Record<string, number>> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
};
const COUNT =
  /\b(?:top|best|strongest|leading|highest[- ]scoring)\s+(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten)\b|\b(\d{1,2}|two|three|four|five|six|seven|eight|nine|ten)\s+(?:best|top|strongest|leading|highest[- ]scoring)?\s*(?:companies|startups|fits|matches|deals|businesses|ones|options)\b/iu;

/** How many companies the words ask for, 1 to 10; null when no number. */
export function askedCount(text: string): number | null {
  const match = COUNT.exec(text);
  const word = (match?.[1] ?? match?.[2])?.toLowerCase();
  if (word === undefined) return null;
  const count = COUNT_WORDS[word] ?? Number(word);
  return Number.isInteger(count) && count >= 1 && count <= 10 ? count : null;
}

const FIT_CUE =
  /\b(?:scor(?:e|es|ed|ing)|fit|fits|fitting|match(?:es|ing)?|rank(?:ed|ing|s)?|pros and cons|pros\b|cons\b|(?:best|strongest|top)\s+(?:\d+\s+|three\s+|five\s+|ten\s+)?(?:companies|startups|fits?|matches|ones|deals)|compare|suit(?:s|ed)?)\b/iu;
const SET_CUE =
  /\b(?:companies|company|startups|founders|deals|businesses|ones|them|pipeline|list)\b/iu;
const RELATIONSHIP_CUE =
  /\b(?:reached out|reach out|contacted|expressed interest|interested in|my (?:pipeline|relationships|connections|deals)|connected (?:with|to)|talking to|in touch with|outreach)\b/iu;
const SAVED_CUE = /\b(?:saved|my saves|shortlist(?:ed)?)\b/iu;
const LIST_CUE = /\b(?:what|which|list|show|name)\b/iu;
/** "in Kenya", "based in South Africa", "from Lagos": a capitalised place. */
const PLACE =
  /\b(?:in|from|based in|out of)\s+((?:[A-Z][a-zA-Z'’-]+)(?:\s+[A-Z][a-zA-Z'’-]+){0,2})/u;
const NOT_PLACES = new Set([
  "I",
  "Q",
  "Capital",
  "Discover",
  "Home",
  "My",
  "The",
  "Them",
]);

/**
 * A profile explanation is not a request for a candidate list. Audit
 * 2026-11-13 item 7: where a reading exists the on-screen subject is the
 * reading's (subject-reading.ts); these words are its no-reading fallback,
 * and a narrowing veto on the warmed sweep.
 */
export function isSingleCompanyQuestion(text: string): boolean {
  return (
    /\b(?:this|that|the selected|the current|the on-screen)\s+(?:company|startup|business)\b/iu.test(
      text,
    ) &&
    !/\b(?:companies|startups|businesses|founders|deals|them|those|these|others|another)\b/iu.test(
      text,
    )
  );
}

/**
 * What set and place a fit question is about, from the words alone; null
 * when it is not one. Bounded fallback (audit 2026-11-13 item 3): used only
 * to warm the sweep before the turn is read, or for a turn with no reading;
 * a reading's fit question decides instead (`fitSweepAskOfReading`).
 * `previous`: the companies the last answer showed, so "rank them" is
 * those and only those (INC-1, live: it came back with ten).
 */
export function fitSweepAsk(
  text: string,
  previous: readonly string[] = [],
  named: readonly string[] = [],
): FitSweepAsk | null {
  const words = text.trim();
  if (words.length === 0 || words.length > 400) return null;
  if (named.length >= 2) {
    return {
      scope: "PREVIOUS",
      place: null,
      fitAsked: true,
      count: Math.min(askedCount(words) ?? named.length, named.length),
      within: [...named],
    };
  }
  if (isSingleCompanyQuestion(words)) return null;
  if (previous.length > 0 && refersToShown(words) && FIT_CUE.test(words)) {
    const asked = askedCount(words);
    return {
      scope: "PREVIOUS",
      place: null,
      fitAsked: true,
      count:
        asked === null ? previous.length : Math.min(asked, previous.length),
      within: [...previous],
    };
  }
  const relationships = RELATIONSHIP_CUE.test(words);
  const saved = SAVED_CUE.test(words);
  const fitAsked = FIT_CUE.test(words) && SET_CUE.test(words);
  // A plain "which companies have I reached out to?" is a list of a set
  // the person owns: the cards come with it, the model still answers.
  const listed = relationships && LIST_CUE.test(words) && SET_CUE.test(words);
  if (!fitAsked && !listed) return null;
  return {
    scope: relationships ? "RELATIONSHIPS" : saved ? "SAVED" : "CANDIDATES",
    place: placeOf(words),
    fitAsked,
    count: askedCount(words),
  };
}

/** Fallback only: a capitalised place in the words (no reading). */
function placeOf(words: string): string | null {
  const found = PLACE.exec(words)?.[1]?.trim() ?? null;
  return found === null || NOT_PLACES.has(found.split(/\s+/u)[0] ?? "")
    ? null
    : found;
}

/**
 * The place a reading named, resolved against the geography reference
 * data (@capital-q/taxonomy/countries): a country's name, in any case or
 * accents, becomes its reference name, which is how a fit profile names a
 * company's head-office country ("Based in Kenya"). Anything else (a city,
 * a region) is kept as they named it, the filter's contract before v98: it
 * is matched against the fit's own words, so an unknown place matches
 * nothing rather than being guessed. Never invents a place.
 */
export function resolvedPlace(place: string | null | undefined): string | null {
  const named = place?.trim() ?? "";
  if (named.length === 0) return null;
  return countryOfName(named)?.name ?? named;
}

/**
 * The one country a DISCOVER reading narrowed to (ISO codes, read by the
 * reader), as its reference name; null for none or more than one.
 */
export function placeOfCountries(
  countries: readonly string[] | undefined,
): string | null {
  const unique = [
    ...new Set((countries ?? []).map((code) => code.toUpperCase())),
  ];
  return unique.length === 1 ? (countryOfIso(unique[0])?.name ?? null) : null;
}

/**
 * A fit question as the turn reader read it (FIT, live 2026-10-09):
 * "give me three good examples of companies I can invest in" and "best
 * companies for me" are fit questions in any words, so the reading, not a
 * list of phrasings, decides that the computed fit answers. The count is
 * the reader's.
 *
 * v98 (audit 2026-11-13 item 3): the set and the place are the reader's
 * too (`scope`, `place`); the words never override them and a place is
 * never read from capitals here. A reading from before v98 has no scope:
 * its own `previous` and `reasons` decide, and "those" in its words is
 * kept for it only (compatibility); it has no place.
 */
export function fitSweepAskOfReading(
  question: {
    readonly text: string;
    readonly count: number | null;
    readonly previous?: boolean | undefined;
    /** v56: they want companies other than those already shown. */
    readonly excludeShown?: boolean | undefined;
    /** v88: and other than those they are already in contact with. */
    readonly excludeRelationships?: boolean | undefined;
    /** v90: they ask why the companies just shown fit: those companies. */
    readonly reasons?: boolean | undefined;
    /** v98: the set it ranks, as read; absent on an older reading. */
    readonly scope?: FitSweepScope | undefined;
    /** v98: the place they narrow to, as read; absent for none. */
    readonly place?: string | null | undefined;
  },
  previous: readonly string[] = [],
  named: readonly string[] = [],
  /** Every company card Q showed in this conversation (v56 exclusion). */
  shown: readonly string[] = previous,
): FitSweepAsk {
  const words = question.text.trim().slice(0, 400);
  if (named.length >= 2) {
    return {
      scope: "PREVIOUS",
      place: null,
      fitAsked: true,
      count: Math.min(question.count ?? named.length, named.length),
      within: [...named],
    };
  }
  // v98: the place is the reading's, resolved against reference data.
  const place = resolvedPlace(question.place);
  const count =
    question.count === null
      ? null
      : Math.min(Math.max(question.count, 1), FIT_SWEEP_CARDS_MAX);
  // v88 (D1): "leaving out companies I'm already in contact with" is their
  // own candidates without their relationships -- never "rank them", and
  // never the relationships set the words' cue would pick.
  if (question.excludeRelationships === true) {
    const pastShown = question.excludeShown === true && shown.length > 0;
    return {
      scope: "CANDIDATES",
      place,
      fitAsked: true,
      count,
      ...(pastShown ? { exclude: [...new Set(shown)] } : {}),
      excludeRelationships: true,
    };
  }
  // v56: "three new ones" after a list is the next best of their own
  // candidates, never the same companies again and never "rank them".
  if (question.excludeShown === true && shown.length > 0) {
    // "Who else fits?" names no number: as many again as the last set
    // (owner live 2026-10-17: ten cards came up while Q spoke of three).
    const again =
      previous.length > 0
        ? Math.min(previous.length, FIT_SWEEP_CARDS_MAX)
        : null;
    return {
      scope: "CANDIDATES",
      place,
      fitAsked: true,
      count: count ?? again,
      exclude: [...new Set(shown)],
    };
  }
  const shownSet = (): FitSweepAsk => ({
    scope: "PREVIOUS",
    // v98: "which of those are in Kenya?" narrows the shown set itself.
    place,
    fitAsked: true,
    count: count === null ? previous.length : Math.min(count, previous.length),
    within: [...previous],
  });
  // v90: "why do they fit?" is about the companies just shown.
  if (previous.length > 0 && question.reasons === true) return shownSet();
  if (question.scope !== undefined) {
    // v98: the reading's set. "Those" with nothing shown has no set of its
    // own: their candidates answer, never a guess at what "those" were.
    if (question.scope === "PREVIOUS")
      return previous.length > 0
        ? shownSet()
        : { scope: "CANDIDATES", place, fitAsked: true, count };
    return { scope: question.scope, place, fitAsked: true, count };
  }
  // Before v98 (no scope read): the reading's own `previous`, and "those"
  // in its words, kept for those readings only.
  if (
    previous.length > 0 &&
    (question.previous === true || refersToShown(words))
  ) {
    return shownSet();
  }
  return { scope: "CANDIDATES", place, fitAsked: true, count };
}

/** A fit question as the reading gives it to the sweep. */
export type ReadFitQuestion = Parameters<typeof fitSweepAskOfReading>[0];

/**
 * The sweep a prepare starts (audit 2026-11-13 item 3, TURN_READER v98). A
 * read fit question decides it -- set, place and count are the reading's,
 * and the words never override it (v56 excludeShown, v88
 * excludeRelationships and v90 reasons included). v88: "leaving out
 * companies I'm already in contact with" read on a DISCOVER question is
 * their candidates without them, placed by that reading's own country.
 *
 * Bounded fallback, the words' cues (`fitSweepAsk`): with no reading yet
 * (a warm-up, replaced by the reading's sweep when the asks differ:
 * `sameSweepAsk`) or none at all, their set and place; on a turn read as
 * another kind, only their set, for cards beside an answer they never
 * decide (a code answer needs a FIT reading), and no place by capitals: a
 * DISCOVER reading's own country, or none.
 */
export function preparedSweepAsk(input: {
  readonly words: string;
  /** The turn was read (any kind). */
  readonly read: boolean;
  readonly fitQuestion: ReadFitQuestion | undefined;
  readonly excludeRelationships: boolean;
  /** A DISCOVER reading's countries (ISO codes), when it read some. */
  readonly discoverCountries: readonly string[] | undefined;
  readonly sets: {
    readonly shownBefore: readonly string[];
    readonly namedComparison: readonly string[];
    readonly shownInConversation: readonly string[];
  };
}): FitSweepAsk | null {
  const { shownBefore, namedComparison, shownInConversation } = input.sets;
  const question: ReadFitQuestion | undefined =
    input.fitQuestion !== undefined
      ? input.excludeRelationships
        ? { ...input.fitQuestion, excludeRelationships: true }
        : input.fitQuestion
      : input.excludeRelationships
        ? {
            text: input.words,
            count: null,
            excludeRelationships: true,
            place: placeOfCountries(input.discoverCountries),
          }
        : undefined;
  if (question !== undefined) {
    return fitSweepAskOfReading(
      question,
      shownBefore,
      namedComparison,
      shownInConversation,
    );
  }
  const ask = fitSweepAsk(input.words, shownBefore, namedComparison);
  return ask === null || !input.read || ask.scope === "PREVIOUS"
    ? ask
    : { ...ask, place: placeOfCountries(input.discoverCountries) };
}

/** Companies computed at once, at most: the cards hold ten. */
export const FIT_SWEEP_MAX = 24;
export const FIT_SWEEP_CARDS_MAX = 10;
/** At most this many companies are left out by the ranking itself. */
export const FIT_EXCLUDE_MAX = 200;

/**
 * The reader's count fills a count the words did not give (owner live
 * 2026-10-17: "give me three new companies that fit my mandate" put ten
 * cards up, because "new" sits between the number and "companies"). The
 * reading understands the number in any wording; words never override a
 * number they did not find. A set of shown or named cards keeps its bound.
 */
export function withReadCount(
  ask: FitSweepAsk | null,
  readCount: number | null,
): FitSweepAsk | null {
  if (ask === null || ask.count !== null || readCount === null) return ask;
  const bounded = Math.min(Math.max(readCount, 1), FIT_SWEEP_CARDS_MAX);
  return {
    ...ask,
    count:
      ask.within === undefined ? bounded : Math.min(bounded, ask.within.length),
  };
}

/**
 * Whether two asks sweep the same thing (set, place, count, ids, the
 * companies left out). A sweep warmed on the words before the reading
 * arrived is kept only when it is the same as the reading's own; otherwise
 * the reading's replaces it (audit 2026-11-13 item 3).
 */
export function sameSweepAsk(a: FitSweepAsk, b: FitSweepAsk): boolean {
  const sameIds = (
    x: readonly string[] | undefined,
    y: readonly string[] | undefined,
  ) => (x ?? []).join(",") === (y ?? []).join(",");
  const sameSet = (
    x: readonly string[] | undefined,
    y: readonly string[] | undefined,
  ) => sameIds([...new Set(x ?? [])].sort(), [...new Set(y ?? [])].sort());
  return (
    a.scope === b.scope &&
    (a.place?.toLowerCase() ?? null) === (b.place?.toLowerCase() ?? null) &&
    a.fitAsked === b.fitAsked &&
    a.count === b.count &&
    sameIds(a.within, b.within) &&
    sameSet(a.exclude, b.exclude) &&
    (a.excludeRelationships === true) === (b.excludeRelationships === true)
  );
}

export type FitSweepResult = {
  readonly ask: FitSweepAsk;
  /** Ranked, highest score first, place-filtered, at most the card cap. */
  readonly fits: readonly RunFit[];
  /** How many companies the set held before the place filter and cap. */
  readonly considered: number;
  /** v56: how many already-shown companies the ranking left out. */
  readonly excluded: number;
  /**
   * v88: their own relationships the ranking left out (they asked for
   * companies they are not in contact with); empty when not asked.
   */
  readonly excludedRelationships: readonly string[];
  readonly calls: readonly QToolCallOutcome[];
};

type OwnSet = {
  readonly relationships: readonly {
    readonly id: string;
    readonly name: string;
  }[];
  readonly saved: readonly { readonly id: string; readonly name: string }[];
};

/** The person's own companies from `list_my_relationships`' result. */
export function ownSetOf(data: unknown): OwnSet {
  const record = (data ?? {}) as {
    readonly relationships?: readonly {
      readonly counterpart?: { kind?: string; id?: string; name?: string };
    }[];
    readonly saved?: readonly { companyId?: string; name?: string }[];
  };
  const relationships = (record.relationships ?? []).flatMap((row) =>
    row.counterpart?.kind === "COMPANY" &&
    typeof row.counterpart.id === "string" &&
    typeof row.counterpart.name === "string"
      ? [{ id: row.counterpart.id, name: row.counterpart.name }]
      : [],
  );
  const saved = (record.saved ?? []).flatMap((row) =>
    typeof row.companyId === "string" && typeof row.name === "string"
      ? [{ id: row.companyId, name: row.name }]
      : [],
  );
  return { relationships, saved };
}

const foldPlace = (words: string): string =>
  words
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/’/gu, "'")
    .toLowerCase();

let englishRegionNames: Intl.DisplayNames | null | undefined;
/** The platform's English name for a country (ICU), as fit profiles say it. */
function icuEnglishName(iso: string): string | null {
  if (englishRegionNames === undefined) {
    try {
      englishRegionNames = new Intl.DisplayNames(["en"], {
        type: "region",
        fallback: "none",
      });
    } catch {
      englishRegionNames = null;
    }
  }
  try {
    return englishRegionNames?.of(iso) ?? null;
  } catch {
    return null;
  }
}

function inPlace(fit: RunFit, place: string): boolean {
  // A country is matched by its reference name and the platform's English
  // name for it: discovery names a head office through ICU.
  const country = countryOfName(place);
  const keys = [
    place,
    ...(country === null
      ? []
      : [country.name, icuEnglishName(country.iso) ?? country.name]),
  ].map(foldPlace);
  const geography = fit.profile.parameters.find(
    (parameter) => parameter.parameter === "GEOGRAPHY",
  );
  const texts = [geography?.reason, fit.line].flatMap((text) =>
    typeof text === "string" ? [foldPlace(text)] : [],
  );
  return keys.some((key) => texts.some((text) => text.includes(key)));
}

/** The score shown out of 10 (ADR 0059), or -1 when none is shown. */
function scoreOf(fit: RunFit): number {
  const shown = fitScoreOutOf10(fit.profile);
  return shown === null ? -1 : Number(shown);
}

/**
 * Compute the fits for the set the question is about, side by side,
 * through the tool port (authorise and firewall included). Never throws:
 * a set it cannot read is an empty result, and the model answers.
 */
export async function runFitSweep(input: {
  readonly ask: FitSweepAsk;
  readonly tools: Pick<QToolPort, "execute">;
  readonly context: QToolExecutionContext;
  /** Tool names this run may use (the unfocused list). */
  readonly available: ReadonlySet<string>;
  /** Their own relationships and saves, already being read this turn. */
  readonly own: Promise<unknown>;
  /**
   * D17 (live 15 Nov 2026): the companies their account digest says they
   * are in touch with. With excludeRelationships these are left out of
   * the ranking too, so the answer's final check (withoutExcludedCompanies)
   * finds nothing to drop after the summary is written.
   */
  readonly inTouch?: Promise<ReadonlySet<string> | InContact> | undefined;
}): Promise<FitSweepResult | null> {
  const { ask, tools, context, available } = input;
  if (!available.has("fit_profile")) return null;
  const calls: QToolCallOutcome[] = [];
  const read = async (
    name: string,
    args: Record<string, unknown>,
    id: string,
  ): Promise<QToolCallOutcome | null> => {
    const outcome = await tools
      .execute({ callId: id, name, arguments: args }, context)
      .catch(() => null);
    if (outcome !== null) calls.push(outcome);
    return outcome;
  };
  const call = async (
    name: string,
    args: Record<string, unknown>,
    id: string,
  ): Promise<RunFit[]> => {
    const outcome = await read(name, args, id);
    return outcome === null ? [] : fitsInOutcome(outcome);
  };
  const own = ownSetOf(await input.own.catch(() => null));
  // v56: only for CANDIDATES; a PREVIOUS or named set is exactly its ids.
  const excluded = new Set(
    ask.scope === "CANDIDATES" ? (ask.exclude ?? []) : [],
  );
  // v88 (D1): their relationships are left out, not added.
  const withoutRelationships =
    ask.scope === "CANDIDATES" && ask.excludeRelationships === true;
  // in-contact.ts: the one reading of who they are in touch with.
  const contact = asInContact(
    withoutRelationships
      ? await (input.inTouch ?? Promise.resolve(null)).catch(() => null)
      : null,
  );
  const relationshipIds = new Set(
    withoutRelationships
      ? [...own.relationships.map((row) => row.id), ...contact.ids]
      : [],
  );
  for (const id of relationshipIds) excluded.add(id);
  // Each company with where it came from, said beside its fit.
  const wanted = new Map<string, FitCandidateSource>();
  const add = (
    rows: readonly { id: string; name: string }[],
    source: FitCandidateSource,
  ) => {
    for (const row of rows) {
      if (excluded.has(row.id)) continue;
      if (!wanted.has(row.id)) wanted.set(row.id, source);
    }
  };
  if (ask.scope === "PREVIOUS") {
    // Exactly the companies just shown, as discovery showed them.
    add(
      (ask.within ?? []).map((id) => ({ id, name: "" })),
      "FEED",
    );
  } else if (ask.scope === "RELATIONSHIPS")
    add(own.relationships, "RELATIONSHIP");
  else if (ask.scope === "SAVED") add(own.saved, "SAVED");
  else {
    // Their own candidates as the platform orders them, plus their own
    // relationships and saves so a place filter has the whole set.
    add(own.relationships, "RELATIONSHIP");
    add(own.saved, "SAVED");
  }
  const ids = [...wanted.keys()].slice(0, FIT_SWEEP_MAX);
  const position = new Map(ids.map((id, index) => [id, index]));
  // The companies are read as sets, one per source, never one fit read
  // per company.
  const bySource = new Map<FitCandidateSource, string[]>();
  for (const id of ids) {
    const source = wanted.get(id) ?? "FEED";
    bySource.set(source, [...(bySource.get(source) ?? []), id]);
  }
  const [top, each] = await Promise.all([
    ask.scope === "CANDIDATES" && available.has("fit_top_candidates")
      ? call(
          "fit_top_candidates",
          // The domain ranks all eligible candidates before taking this
          // window. Fetch only the requested count when no place filter
          // needs a wider set; ten rich profiles can exceed the tool bound.
          // Owner live 18 Nov 2026 (Zino, 34 relationships): the companies
          // left out are left out by the ranking itself, before its top-N
          // window is taken (excludeCompanyIds); widening a ten-wide window
          // by them returned only companies they were in touch with, and
          // the answer fell to a model holding the unfiltered list. Only
          // GateQ applicants, known by name, still widen the window.
          {
            limit:
              ask.place === null
                ? Math.min(
                    (ask.count ?? FIT_SWEEP_CARDS_MAX) + contact.names.size,
                    FIT_SWEEP_CARDS_MAX,
                  )
                : FIT_SWEEP_CARDS_MAX,
            ...(excluded.size === 0
              ? {}
              : {
                  excludeCompanyIds: [...excluded].slice(0, FIT_EXCLUDE_MAX),
                }),
          },
          "q-fit-sweep-top",
        )
      : Promise.resolve([] as RunFit[]),
    Promise.all(
      [...bySource].map(([source, companyIds]) =>
        readFitSets({
          ids: companyIds,
          read,
          sets: available.has("fit_top_candidates"),
          source,
          callId: `q-fit-sweep-${source.toLowerCase()}`,
        }),
      ),
    ),
  ]);
  // A set's entries come in the fit order; ties keep the asked order, as
  // one read per company did.
  const named = each
    .flat()
    .flatMap((outcome) => (outcome === null ? [] : fitsInOutcome(outcome)))
    .sort(
      (a, b) =>
        (position.get(a.companyId) ?? 0) - (position.get(b.companyId) ?? 0),
    );
  const byId = new Map<string, RunFit>();
  const leftOut = new Set<string>();
  const leftOutRelationships = new Set<string>();
  for (const fit of [...top, ...named]) {
    if (
      relationshipIds.has(fit.companyId) ||
      (withoutRelationships && contact.names.has(nameKey(fit.name)))
    ) {
      leftOutRelationships.add(fit.companyId);
      continue;
    }
    if (excluded.has(fit.companyId)) {
      leftOut.add(fit.companyId);
      continue;
    }
    if (!byId.has(fit.companyId)) byId.set(fit.companyId, fit);
  }
  const all = [...byId.values()];
  const placed =
    ask.place === null
      ? all
      : all.filter((fit) => inPlace(fit, ask.place ?? ""));
  const ranked = placed
    .map((fit, index) => ({ fit, index, score: scoreOf(fit) }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, FIT_SWEEP_CARDS_MAX)
    .map(({ fit }) => fit);
  return {
    ask,
    fits: ranked,
    considered: ask.scope === "CANDIDATES" ? all.length : wanted.size,
    // The shown companies left out, whether the ranking left them out
    // before its window (excludeCompanyIds) or they surfaced and were
    // dropped here.
    excluded: new Set(
      [
        ...leftOut,
        ...(ask.scope === "CANDIDATES" ? (ask.exclude ?? []) : []),
      ].filter((id) => !relationshipIds.has(id)),
    ).size,
    // D17b (live 15 Nov 2026, run 99b213d4): every company they are in
    // touch with was left out, most before any fit row was read (`wanted`
    // skips them), so counting only those that surfaced said 0 and the
    // answer "None of these is a company you're already in touch with".
    excludedRelationships: [
      ...new Set([...relationshipIds, ...leftOutRelationships]),
    ],
    calls,
  };
}
