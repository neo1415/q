import { type ApiSession } from "@capital-q/api-client";
import {
  type OnboardingResponseValue,
  type OnboardingSessionView,
  type QSentenceGestures,
} from "@capital-q/contracts";
import {
  FOUNDER_DEFINITION_CURRENT,
  FOUNDER_INTERVIEW_CUES,
} from "@capital-q/founder-onboarding";
import {
  INVESTOR_DEFINITION_CURRENT,
  INVESTOR_HARD_EXCLUSION_STEPS,
  INVESTOR_INTERVIEW_CUES,
  INVESTOR_SOFT_EXCLUSION_STEPS,
} from "@capital-q/investor-onboarding";
import {
  normaliseWebsite,
  type OnboardingStepManifest,
} from "@capital-q/onboarding";
import { type ModelGateway } from "@capital-q/model-gateway";
import {
  type ConversationTurnReading,
  type SpeechDelivery,
  type InterviewConductorResult,
  type InterviewOpenStep,
  type QualitativeMeaning,
  type TurnTrace,
  type InterviewDestination,
} from "@capital-q/q-core";
/**
 * Facts read from the person's own documents that wait on screen for their
 * confirmation: the "I picked up" panel's count. While any wait, their
 * material is in and read, whatever step is open.
 */
export function documentFindingsIn(view: OnboardingSessionView): number {
  return view.pendingSuggestions.filter((suggestion) =>
    // A document of theirs, or one version of it.
    suggestion.sourceRefs.some(
      (ref) =>
        ref.sourceType === "EVIDENCE_DOCUMENT" ||
        ref.sourceType === "EVIDENCE_DOCUMENT_VERSION",
    ),
  ).length;
}

/**
 * Q conducting the interview (CQ-Q-VOICE-001 rework).
 *
 * One turn: read the session as Capital Q's records hold it, hand the model
 * the open steps with their real options, what is known, what is pending,
 * and what the person said; get back what Q says next and a structured
 * reading of the words. Then the deterministic part: every proposed
 * answer is checked against the step's own kind and options, material
 * values are held for the person's confirmation instead of recorded,
 * categories are mapped through the platform's classifier and read back,
 * and everything that survives is committed through the onboarding
 * runtime's normal validated submit under the person's own token.
 *
 * The model never records anything. It proposes; the runtime disposes.
 */

/** The gateway seam, narrowed to what this needs: one dialogue task, structured output. */
export type InterviewGateway = Pick<ModelGateway, "execute">;

export type InterviewTurnInput = {
  readonly session: ApiSession;
  readonly onboardingSessionId: string;
  readonly journeyType: "founder" | "investor";
  readonly channel: "voice" | "text";
  readonly attribution: {
    readonly tenantId: string;
    readonly userId: string;
    readonly correlationId: string;
  };
  /** Empty for the opening line. */
  readonly utterance: string;
  /**
   * The founder profile section they came to fill (profile-sections key):
   * Q asks that section's question first. Unknown keys change nothing.
   */
  readonly focus?: string | undefined;
  /**
   * A review step whose confirm button the person tapped under Q's
   * read-back (sweep D1): their act, not words. Typed turns only.
   */
  readonly confirmReview?: string | undefined;
  /**
   * What they typed when they created the account (QX-004 core gate §2).
   *
   * Captured at sign-up and then, until now, never used: Q asked "what is
   * the name of your firm?" of somebody who had just written it into the
   * registration form. That is the single most obvious way for a product
   * to look like it is not paying attention.
   *
   * It is a CANDIDATE and nothing more. Text a person typed into a form
   * is not an authoritative organisation, it is not a membership, and it
   * is certainly not proof that this is the entity they are setting up —
   * somebody may register with their employer's name and invest through
   * a separate vehicle. So it is offered for confirmation and recorded
   * only once they say yes, which is the ordinary path every other answer
   * takes.
   */
  readonly signup?:
    | {
        readonly displayName: string | null;
        readonly organisationName: string | null;
      }
    | undefined;
  readonly recentTurns: readonly {
    readonly role: "person" | "q";
    readonly text: string;
  }[];
  /**
   * What Capital Q found on the public web about this subject, and what
   * it looked for and could not find (Workstream C's presence reader).
   *
   * Structural rather than imported, so that the transport can be wired
   * in the route without this module taking a dependency on the research
   * packages. The caller maps the presence reader's own types onto it.
   *
   * Two rules, both enforced below rather than asked for politely:
   *
   * **It is never an answer.** These become platform NOTES — prose for
   * the model to speak from — and never `answers`, never a candidate,
   * never a commit. A page on the internet is provenance; only the
   * person is authority. An absence is not evidence of anything either:
   * "no public investment profile" says something about the web, not
   * about them.
   *
   * **It never reaches an investor's mandate.** Declared Mandate is not
   * Observed Behaviour and is not Q Inference. A finding about an
   * investor may be spoken as context — "I couldn't find a public
   * investment profile, and you said you have just started, so that
   * makes sense" — and may never be offered for a mandate step.
   */
  readonly research?:
    | {
        readonly findings: readonly {
          readonly statement: string;
          readonly domains: readonly string[];
          readonly stepKey: string | null;
        }[];
        readonly absences: readonly {
          readonly code: string;
          readonly stepKey: string | null;
        }[];
      }
    | undefined;
  readonly signal?: AbortSignal | undefined;
};

export type InterviewOption = {
  readonly key: string;
  readonly label: string;
  readonly description?: string | undefined;
};

export type InterviewTurnOutcome = {
  /** What Q says. */
  readonly reply: string;
  readonly intent: InterviewConductorResult["intent"];
  /** The step Q is asking, and its options when they should be shown. */
  readonly asking: {
    readonly stepKey: string;
    readonly kind: InterviewOpenStep["kind"];
    readonly options: readonly InterviewOption[];
    readonly maxChoices: number | undefined;
  } | null;
  /** Steps recorded this turn. */
  readonly recorded: readonly string[];
  /** Steps set aside this turn. */
  readonly skipped: readonly string[];
  /** A question for Q, when the person asked one (a lookup becomes one). */
  readonly questionForQ: string | null;
  /**
   * The subject Q is going to look up unprompted, when this turn started
   * one (QX-004 §1.1, §1.2). Nobody asked for it, so what it does not
   * find is not announced — the caller reads this to treat the run as a
   * look-up rather than an answer.
   */
  readonly researching: string | null;
  /** Where the person asked to be taken, validated against the fixed list. */
  readonly navigate: InterviewDestination | null;
  /** Set when Q has stopped conducting and leaves the person with the form. */
  readonly handoff: "FORM" | null;
  /** A name or term the person corrected the pronunciation of. */
  readonly pronounce: { readonly term: string; readonly sayAs: string } | null;
  /** Warnings issued so far in this session about derailing the interview. */
  readonly warnings: number;
  /**
   * Q's patience after this turn (founder direction 2026-09-30): what the
   * screen does (send them to look around, or show the account paused)
   * and how Q looks and sounds. Absent from paths that do not count.
   */
  readonly conduct?:
    | {
        readonly action:
          | "NONE"
          | "STEER_BACK"
          | "STEER_BACK_FIRMLY"
          | "ROUTE_AWAY"
          | "SUSPEND";
        readonly mood: "CALM" | "IMPATIENT" | "STERN";
      }
    | undefined;
  /** The session after this turn. */
  readonly view: OnboardingSessionView;
  /** True when the model could not be reached and Q spoke a fallback line. */
  readonly degraded: boolean;
  /**
   * What the turn was, in the conversation core's closed vocabulary
   * (CQ-QX-005). Null only when no model answered.
   */
  readonly reading: ConversationTurnReading | null;
  /**
   * The question to return to once an interruption — a question of
   * theirs, a research run — is over, said the way Q would ask it. A
   * caller that carried the interruption speaks this after it.
   */
  readonly resume: {
    readonly stepKey: string;
    readonly question: string;
  } | null;
  /** Meaning kept beside a field this session, in the person's words. */
  readonly qualitative: readonly QualitativeMeaning[];
  /** raw STT → normalised → classification → extracted → persisted. */
  readonly trace: TurnTrace | null;
  /** The steps the reply asks about, in order (CQ-QX-008). */
  readonly askingAbout?: readonly string[] | undefined;
  /** What waits on the person's decision (CQ-QX-008). */
  readonly pending?:
    | {
        readonly recommendations: readonly {
          readonly stepKey: string;
          readonly value: string;
          readonly rationale: string | null;
        }[];
        readonly held: readonly {
          readonly stepKey: string;
          readonly value: string;
        }[];
      }
    | undefined;
  /**
   * How the reply should sound, as the model asked (CQ-VOICE-010). For the
   * speech layer only. It is never part of `reply`, the thread or memory.
   * Absent on every path where the model did not write the reply.
   */
  readonly delivery?: SpeechDelivery | null | undefined;
  /** PRESENCE: what Q's particles form for which sentence of the reply. */
  readonly gestures?: QSentenceGestures | undefined;
  /** The person asked to pause: the conductor asks nothing after this reply. */
  readonly pausing?: boolean | undefined;
  /**
   * A finding the reply puts to the person for confirmation (the
   * conductor's queue): "I found X — is that you / your website?".
   */
  readonly confirming?:
    { readonly key: string; readonly kind: "PERSON" | "WEBSITE" } | undefined;
  /** The reply resumed a conversation already under way: no greeting. */
  readonly resumed?: boolean | undefined;
};

export type OnboardingRefusal = {
  /**
   * The service's own sentence, kept for the log and for the rare refusal
   * that names no step.
   *
   * NOT the thing a person hears when the refusal is a prerequisite: a
   * backend validation message is a diagnostic, it is written for whoever
   * is reading the logs, and making it the words Q speaks would turn it
   * into a UX contract that nobody meant to sign. What Q says is composed
   * from `needs` and the step's own question.
   */
  readonly because: string | null;
  /**
   * The step the service says must be answered first, when it named one.
   *
   * The journey has prerequisites, and it reports a missed one as a
   * validation code shaped `<step>_required` — "mandate_context_required",
   * "investor_type_required". That is the authoritative answer to "what
   * should Q ask next", so it is the one used: no guessing at an order, no
   * list of steps kept in step with the definition by hand.
   */
  readonly needs: string | null;
};

/**
 * What an owning service said when it refused an answer.
 *
 * Its own sentence and the step it named, and nothing else: a status code
 * is not something to read out, a stack is not either, and a message
 * Capital Q did not compose has no business being spoken. Both are null
 * whenever the refusal carries neither, and Q falls back to saying plainly
 * that it did not go in.
 */
export function readRefusal(error: unknown): OnboardingRefusal {
  const nothing: OnboardingRefusal = { because: null, needs: null };
  if (typeof error !== "object" || error === null) return nothing;
  const problem = (error as { readonly problem?: unknown }).problem;
  if (typeof problem !== "object" || problem === null) return nothing;

  const sentence = (value: unknown): string | null => {
    if (typeof value !== "string") return null;
    const trimmed = value.trim();
    if (trimmed.length === 0 || trimmed.length > 200) return null;
    return /[.!?]$/.test(trimmed) ? trimmed : `${trimmed}.`;
  };

  const errors = (problem as { readonly errors?: unknown }).errors;
  const first: unknown = Array.isArray(errors) ? errors[0] : undefined;
  const violation =
    typeof first === "object" && first !== null
      ? (first as { readonly code?: unknown; readonly message?: unknown })
      : undefined;

  const code = typeof violation?.code === "string" ? violation.code : "";
  const required = /^(.+)_required$/.exec(code);
  return {
    because:
      sentence(violation?.message) ??
      sentence((problem as { readonly detail?: unknown }).detail),
    needs: required?.[1] ?? null,
  };
}

/**
 * What somebody typed when they created the account, read from their own
 * access token (QX-004 core gate §2).
 *
 * Supabase carries `user_metadata` in the JWT, which is where the sign-up
 * form's name and organisation land. Reading it here rather than asking
 * the browser to send it keeps the browser out of it entirely: the token
 * is already the person's proof of who they are, and a field a client
 * could set would be a field a client could lie about.
 *
 * It is bounded and treated as text a person typed. Never authority.
 */
export function signupContextFromToken(accessToken: string): {
  readonly displayName: string | null;
  readonly organisationName: string | null;
} {
  const metadata = signupMetadataOf(accessToken);
  return {
    displayName: metadataText(metadata, "display_name", 80),
    organisationName: metadataText(metadata, "organisation_name", 120),
  };
}

/**
 * The journey chosen at registration (raising or investing), from the
 * same token metadata. Text the person chose; never authority.
 */
export function intendedJourneyFromToken(
  accessToken: string,
): "founder" | "investor" | null {
  const value = metadataText(
    signupMetadataOf(accessToken),
    "intended_journey",
    20,
  );
  return value === "founder" || value === "investor" ? value : null;
}

function signupMetadataOf(accessToken: string): Record<string, unknown> | null {
  try {
    const payload = accessToken.split(".")[1];
    if (payload === undefined) return null;
    const decoded: unknown = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8"),
    );
    const metadata =
      typeof decoded === "object" && decoded !== null
        ? (decoded as { readonly user_metadata?: unknown }).user_metadata
        : undefined;
    return typeof metadata === "object" && metadata !== null
      ? (metadata as Record<string, unknown>)
      : null;
  } catch {
    // A token we cannot read is a person we greet without their details.
    return null;
  }
}

function metadataText(
  metadata: Record<string, unknown> | null,
  key: string,
  max: number,
): string | null {
  const value = metadata?.[key];
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length === 0 || trimmed.length > max ? null : trimmed;
}

export function definitionFor(journey: "founder" | "investor") {
  return journey === "founder"
    ? FOUNDER_DEFINITION_CURRENT
    : INVESTOR_DEFINITION_CURRENT;
}

export function optionsOf(
  step: OnboardingStepManifest,
): readonly InterviewOption[] {
  const configuration = step.configuration;
  if (
    configuration.stepType === "single_select" ||
    configuration.stepType === "multi_select"
  ) {
    return configuration.options
      .filter(
        (option) =>
          !(
            option.optionKey === MUST_OPTION_KEY &&
            MUST_NOT_ENFORCED.has(step.stepKey)
          ),
      )
      .map((option) => ({
        key: option.optionKey,
        label: option.label,
        description: option.description,
      }));
  }
  return [];
}

const MUST_OPTION_KEY = "must";

/**
 * Strengths whose "Must match" Discover does not enforce (live 2026-11-15
 * D5): Q offers only what the ranking honours. A must-match geography is
 * hard eligibility (eligibility.v6); a sector, founder or green-flag
 * strength is a ranking preference, so Q offers strong or nice to have.
 */
export const MUST_NOT_ENFORCED: ReadonlySet<string> = new Set([
  "I3.sector_strength",
  "I5.founder_strength",
  "I6.green_flag_strength",
]);

/**
 * Steps whose numbers are money.
 *
 * Read off the step key rather than off a unit, because the journey's
 * range steps carry no currency of their own — the currency is a
 * separate step, which is exactly why "50000" could be spoken as a bare
 * integer for as long as it was.
 */
export const MONEY_STEP =
  /cheque|target_amount|valuation|round_size|revenue|mrr|arr|burn|cash/i;

/** Steps whose number is a calendar year ("F1.founded_year"). */
export const YEAR_STEP = /(?:^|[._])(?:\w+_)?year$/i;

/** The symbol for each currency the journey offers. Domain reference data. */
const CURRENCY_SYMBOLS: Readonly<Record<string, string>> = {
  usd: "$",
  eur: "€",
  gbp: "£",
  ngn: "₦",
  kes: "KSh",
  zar: "R",
  aed: "AED ",
  inr: "₹",
  sgd: "S$",
};

/**
 * A stored figure as a person would say it (Workstream A).
 *
 * Capital Q keeps the canonical number — 50000 is what goes to the
 * owning service, and nothing here changes that. This is only how the
 * same number is rendered when Q speaks or writes it, because live Q
 * said "Minimum cheque: 50000. Is that right?" at somebody, and a
 * machine reading its own database out loud is the least institutional
 * thing a product can do.
 *
 * Millions and billions are named; everything else is grouped. A figure
 * that is not a round million keeps one decimal ("1.5 million") rather
 * than becoming a seven-digit string again.
 */
function spokenFigure(value: number): string {
  if (!Number.isFinite(value)) return String(value);
  const say = (n: number, scale: string): string => {
    const rounded = Math.round(n * 10) / 10;
    return `${Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1)} ${scale}`;
  };
  const magnitude = Math.abs(value);
  if (magnitude >= 1e9) return say(value / 1e9, "billion");
  if (magnitude >= 1e6) return say(value / 1e6, "million");
  return new Intl.NumberFormat("en-GB").format(value);
}

/** A figure with its currency in front of it, when the step is money. */
function spokenMoney(value: number, currency: string | null): string {
  const symbol =
    currency === null ? "" : (CURRENCY_SYMBOLS[currency.toLowerCase()] ?? "");
  return `${symbol}${spokenFigure(value)}`;
}

export function describeValue(
  step: OnboardingStepManifest | undefined,
  value: OnboardingResponseValue,
  /** The currency the session has recorded, for money steps. */
  currency?: string | null,
): string {
  const options = step === undefined ? [] : optionsOf(step);
  const label = (key: string) =>
    options.find((option) => option.key === key)?.label ?? key;
  switch (value.type) {
    case "SINGLE_SELECT":
      return label(value.optionKey);
    case "MULTI_SELECT":
      return value.optionKeys.map(label).join(", ");
    case "RANGE": {
      const number = Number.parseFloat(value.value);
      if (!Number.isFinite(number)) return value.value;
      if (step !== undefined && MONEY_STEP.test(step.stepKey)) {
        return spokenMoney(number, currency ?? null);
      }
      // A year is a year, never a grouped figure (re-check 2026-11-15 D8:
      // "Founding year: 2,024").
      if (step !== undefined && YEAR_STEP.test(step.stepKey)) {
        return Number.isInteger(number) ? String(number) : value.value;
      }
      // The step's own unit, so a margin reads "61%" and not "61" (live
      // 2026-10-28, founder 7982610e).
      const unit =
        step?.configuration.stepType === "range"
          ? step.configuration.unit
          : undefined;
      return unit === undefined
        ? spokenFigure(number)
        : unit === "%"
          ? `${spokenFigure(number)}%`
          : `${spokenFigure(number)} ${unit}`;
    }
    case "TEXT":
      return wholeWordsWithin(value.text, 600);
    case "CONFIRMATION":
      return value.confirmed ? "confirmed" : "not confirmed";
    case "RESOURCE_REFERENCE":
      return `${String(value.resourceIds.length)} recorded`;
  }
}

/**
 * The currency the session holds, as the cheque steps' option key.
 *
 * Null until the currency step is answered, which is a real state and
 * not a reason to invent dollars: an unlabelled "50,000" is honest,
 * and "$50,000" against a naira mandate is not.
 */
export function recordedCurrency(
  view: OnboardingSessionView,
  steps: ReadonlyMap<string, OnboardingStepManifest>,
  /**
   * The money step the currency is for. A journey holds more than one
   * currency step (the founder's financials in one, the raise in another;
   * live 2026-10-28: KSh 2.1m of monthly revenue read back as "$2.1
   * million" under the raise's dollars). The step's own phase names its
   * currency; only with none is the journey's first one used.
   */
  forStepKey?: string,
): string | null {
  const phase = forStepKey?.split(".")[0];
  const currencyOf = (response: OnboardingSessionView["responses"][number]) =>
    /currency$/.test(response.stepKey) &&
    response.value.type === "SINGLE_SELECT" &&
    steps.get(response.stepKey) !== undefined
      ? response.value.optionKey
      : null;
  if (phase !== undefined) {
    for (const response of view.responses) {
      if (response.stepKey.split(".")[0] !== phase) continue;
      const currency = currencyOf(response);
      if (currency !== null) return currency;
    }
  }
  for (const response of view.responses) {
    if (!/\.currency$/.test(response.stepKey)) continue;
    const currency = currencyOf(response);
    if (currency !== null) return currency;
  }
  return null;
}

export function toOpenStep(
  step: OnboardingStepManifest,
  view: OnboardingSessionView,
): InterviewOpenStep | null {
  const c = step.configuration;
  const base = {
    stepKey: step.stepKey,
    question: c.prompt,
    required: step.required,
    ...(c.whyQAsks === undefined ? {} : { note: c.whyQAsks }),
  };
  switch (c.stepType) {
    case "single_select":
      return { ...base, kind: "ONE_OF", options: [...optionsOf(step)] };
    case "multi_select":
      return {
        ...base,
        kind: "MANY_OF",
        options: [...optionsOf(step)],
        maxChoices: c.maxSelections,
      };
    case "range":
      return {
        ...base,
        kind: "NUMBER",
        min: c.min,
        max: c.max,
        ...(c.unit === undefined ? {} : { unit: c.unit }),
      };
    case "short_text":
      return { ...base, kind: "SHORT_TEXT" };
    case "long_text":
    case "voice_text":
      return { ...base, kind: "LONG_TEXT" };
    case "confirmation":
      // A review of what has been gathered: Q reads it back in speech
      // before it asks, rather than asking for a "confirmation".
      return {
        ...base,
        kind: "YES_NO",
        // Yes and no, as two things a person can tap.
        //
        // A step whose whole content is "is that right?" had nothing on
        // screen to answer it with, so somebody in a noisy room, or who
        // would rather not talk, was stuck on the one question that only
        // needs a nod. The labels are what they would have said.
        options: [
          { key: "yes", label: "Yes, that's right" },
          { key: "no", label: "No, something's off" },
        ],
        note: [
          base.note,
          "This is a review of what has been gathered so far: before asking, read the key KNOWN ANSWERS back in one or two natural spoken sentences (name, what the company does, stage, where it is based, the round), then ask whether that is right.",
        ]
          .filter((n): n is string => n !== undefined)
          .join(" "),
      };
    case "document_upload": {
      // QA F1/O1 (24 Oct): the panel said "11 to confirm" from their deck
      // while Q said the deck had not been read and pointed to the upload
      // button. Q reads the same state the panel shows: facts read from
      // their own documents and waiting for them mean the material is in.
      const fromTheirDocuments = documentFindingsIn(view);
      if (fromTheirDocuments > 0) {
        return {
          ...base,
          kind: "DOCUMENT",
          note: [
            base.note,
            `Their material is already in and read: ${String(fromTheirDocuments)} ${fromTheirDocuments === 1 ? "fact" : "facts"} from it ${fromTheirDocuments === 1 ? "waits" : "wait"} on screen for their confirmation. Never say it has not been read and never ask them to upload it; if it comes up, point them to confirm what you found.`,
          ]
            .filter((n): n is string => n !== undefined)
            .join(" "),
        };
      }
      return {
        ...base,
        kind: "DOCUMENT",
        note: [
          base.note,
          // Words never fill this step (onboarding-port's UPLOAD_ONLY_REASON);
          // telling the loop to record them made it retry every turn.
          "An upload, not a question to press: ask once what they already have (a deck, a financial model, accounts). Their words do not fill this step and are not recorded for it; an upload does. Say they can add anything with the upload button whenever they like (for a founder with no deck, offer to make one), and move on. Never ask this step a second time.",
        ]
          .filter((n): n is string => n !== undefined)
          .join(" "),
      };
    }
    case "reference_select": {
      if (c.resourceType === "TAXONOMY_NODE") {
        return { ...base, kind: "CATEGORIES", maxChoices: c.maxItems };
      }
      // A reference step with server-listed candidates (an investor's
      // mandates) is a choice among them when the view carries them.
      const current = view.currentStep;
      const context =
        current !== null && current.stepKey === step.stepKey
          ? current.context
          : undefined;
      const list = context?.["candidates"];
      if (Array.isArray(list)) {
        const options: InterviewOption[] = [];
        for (const item of list) {
          if (typeof item !== "object" || item === null) continue;
          const record = item as Record<string, unknown>;
          const id = record["mandateId"] ?? record["id"];
          const name = record["name"] ?? record["label"];
          if (typeof id === "string" && typeof name === "string") {
            options.push({ key: id, label: name });
          }
        }
        if (options.length > 0) {
          return { ...base, kind: "ONE_OF", options };
        }
      }
      return null;
    }
  }
}

/** A reading as a list of strings, whatever shape the model used. */
function asList(raw: string | readonly string[] | boolean): readonly string[] {
  if (typeof raw === "string") return [raw];
  if (typeof raw === "boolean") return [];
  return raw;
}

const NUMBER_WORDS: Readonly<Record<string, number>> = {
  zero: 0,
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
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
};
/**
 * Digits in any script the platform hears as ASCII digits, with the Arabic
 * decimal and grouping marks as "." and "," (owner 2026-10-16: "١٫٥ مليون"
 * was a figure nobody could read, so the raise was refused).
 */
export function asciiDigits(text: string): string {
  return text
    .replace(/[\u0660-\u0669]/gu, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06f0-\u06f9]/gu, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/\u066b/gu, ".")
    .replace(/\u066c/gu, ",");
}

/** Arabic dual forms of the scale words: two of the unit, said in one word. */
const ARABIC_DUAL_SCALES: Readonly<Record<string, number>> = {
  ألفا: 2e3,
  ألفي: 2e3,
  ألفين: 2e3,
  الفا: 2e3,
  الفي: 2e3,
  الفين: 2e3,
  مليونا: 2e6,
  مليوني: 2e6,
  مليونين: 2e6,
  مليارا: 2e9,
  ملياري: 2e9,
  مليارين: 2e9,
};

export const SCALE_WORDS: Readonly<Record<string, number>> = {
  // Scale words in the languages people answer in (live AJ 2026-10-16:
  // "400 mille euros" was saved as 400). Each is unambiguous: Spanish and
  // Portuguese "mil" is a thousand, never a million.
  mille: 1e3,
  mil: 1e3,
  tausend: 1e3,
  millions: 1e6,
  millón: 1e6,
  millon: 1e6,
  millones: 1e6,
  milhão: 1e6,
  milhões: 1e6,
  millionen: 1e6,
  mio: 1e6,
  mn: 1e6,
  milliard: 1e9,
  milliards: 1e9,
  mrd: 1e9,
  bn: 1e9,
  lakh: 1e5,
  lakhs: 1e5,
  crore: 1e7,
  crores: 1e7,
  // Arabic scale words ("ألف", "مليون", "مليار") and their plurals.
  ألف: 1e3,
  الف: 1e3,
  آلاف: 1e3,
  الاف: 1e3,
  مليون: 1e6,
  ملايين: 1e6,
  مليار: 1e9,
  hundred: 100,
  thousand: 1e3,
  k: 1e3,
  million: 1e6,
  m: 1e6,
  billion: 1e9,
  b: 1e9,
};

/**
 * A number as a person says it: "four", "twenty five", "three hundred
 * million", "1.5 million", "300m". The recogniser writes small numbers
 * as words as often as not, and "four" read as no number at all was a
 * team-size question asked twice (2026-09-17). Digits and words may mix;
 * a word that is none of these ends the reading.
 */
function spokenNumber(text: string): number | null {
  const tokens = asciiDigits(text)
    .toLowerCase()
    // A currency code or sign fastened to the figure ("USD1.5m", "AED180k").
    .replace(/\b([a-z]{3})(?=\d)/g, "$1 ")
    .replace(/[,$€£₦]/g, "")
    .replace(/-/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 0);
  let total = 0;
  let current = 0;
  let sawNumber = false;
  let previous = "";
  let lastScale = 0;
  for (const token of tokens) {
    const before = previous;
    previous = token;
    if (/^\d+(?:\.\d+)?$/.test(token)) {
      current += Number.parseFloat(token);
      sawNumber = true;
      continue;
    }
    const digitsWithScale = /^(\d+(?:\.\d+)?)([kmb])$/.exec(token);
    if (digitsWithScale !== null) {
      current += Number.parseFloat(digitsWithScale[1] ?? "0");
      const scale = SCALE_WORDS[digitsWithScale[2] ?? ""] ?? 1;
      total += current * scale;
      current = 0;
      sawNumber = true;
      continue;
    }
    const word = NUMBER_WORDS[token];
    if (word !== undefined) {
      current += word;
      sawNumber = true;
      continue;
    }
    // "four and a half million" (live 2026-09-30): a half of the unit
    // being counted, before its scale.
    if (token === "half" && sawNumber) {
      // "a million and a half": half of the scale just counted.
      if (current === 0 && lastScale > 0) total += lastScale / 2;
      else current += 0.5;
      continue;
    }
    const scale = SCALE_WORDS[token];
    // "a thousand", "north of a million": the article counts one.
    if (scale !== undefined && !sawNumber && before === "a") {
      current = 1;
      sawNumber = true;
    }
    if (scale !== undefined && sawNumber) {
      if (scale === 100) {
        current = (current === 0 ? 1 : current) * 100;
      } else {
        total += (current === 0 ? 1 : current) * scale;
        current = 0;
        lastScale = scale;
      }
      continue;
    }
    if (
      token === "and" ||
      token === "a" ||
      token === "about" ||
      token === "just" ||
      token === "around"
    ) {
      continue;
    }
    if (sawNumber) {
      break;
    }
  }
  if (!sawNumber) return null;
  const value = total + current;
  return Number.isFinite(value) ? value : null;
}

/**
 * Every figure a sentence states in words: "there's only one founder"
 * states 1, "about five million dollars" states 5,000,000. Figures in
 * digits are read by the caller, so none is counted twice. A
 * validator's normalisation (ADR 0011 §4), so the write check can tell a
 * figure said aloud from one nobody said; it decides nothing about
 * meaning.
 */
export function spokenFiguresIn(text: string): readonly number[] {
  const tokens = asciiDigits(text)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .split(/\s+/)
    .filter((t) => t.length > 0);
  const figures: number[] = [];
  for (let start = 0; start < tokens.length; start += 1) {
    const first = tokens[start] ?? "";
    // Arabic duals are a figure on their own: "مليوني دولار" is two
    // million (live AP: the raise amount was refused as no figure).
    const dual = ARABIC_DUAL_SCALES[first.replace(/^(?:و|ب|ل)/u, "")];
    if (dual !== undefined) {
      figures.push(dual);
      continue;
    }
    const opens =
      NUMBER_WORDS[first.replace(/-.*/, "")] !== undefined ||
      (first === "a" && SCALE_WORDS[tokens[start + 1] ?? ""] !== undefined);
    // Only where a figure begins: "five million" is 5,000,000, not also
    // the "million" read from its second word.
    if (!opens) continue;
    const previous = tokens[start - 1] ?? "";
    // "half a million" is 500,000, not "a million".
    if (previous === "half" && first === "a") {
      const scale = SCALE_WORDS[tokens[start + 1] ?? ""];
      if (scale !== undefined) {
        figures.push(scale / 2);
        continue;
      }
    }
    if (
      start > 0 &&
      (NUMBER_WORDS[previous.replace(/-.*/, "")] !== undefined ||
        SCALE_WORDS[previous] !== undefined ||
        /^[$€£₦]?\d/.test(previous))
    ) {
      continue;
    }
    const figure = spokenNumber(tokens.slice(start).join(" "));
    if (figure !== null) figures.push(figure);
  }
  return figures;
}

function asNumberString(value: unknown): string | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return String(value);
  }
  if (typeof value !== "string") {
    return null;
  }
  const number = spokenNumber(value);
  return number === null ? null : String(number);
}

/**
 * A web address as a person says it: "savage bridge dot com", "www dot
 * vaultlyne dot com", "https://x.io". Spoken words become the host, and a
 * bare host gets the scheme the profile expects. Live, "Savage Bridge dot
 * com" was recorded as the company's website, letter for letter.
 */
export function spokenUrl(text: string): string {
  // The one canonical form the form uses too (P1-9, onboarding plan
  // 2026-11-07). Words that are no web address are kept as said: the
  // write refuses them and Q says it did not go in.
  try {
    return normaliseWebsite(text);
  } catch {
    return text.trim();
  }
}

/** Text cut to `max` characters at the last word boundary that fits. */
export function fitted(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const space = cut.lastIndexOf(" ");
  return (space > max * 0.6 ? cut.slice(0, space) : cut).trimEnd();
}

/** A model reading → the step's own value, or null when it does not fit. */
export function toResponseValue(
  step: OnboardingStepManifest,
  raw: string | readonly string[] | boolean,
): OnboardingResponseValue | null {
  const c = step.configuration;
  const options = optionsOf(step);
  /**
   * The option a phrase names. Exact key or label first; then a label
   * whose words are all in the phrase ("pitch deck" in "the pitch deck we
   * have"); then a phrase that is plainly one of the catch-alls. Live, a
   * model wrote "demo" for a step whose options are deck, model, accounts,
   * profile, other and nothing yet, and the answer was dropped without a
   * word, so the question came round again twice.
   */
  const keyOf = (text: string): string | null => {
    const wanted = text.trim().toLowerCase();
    if (wanted.length === 0) return null;
    const exact = options.find(
      (option) =>
        option.key.toLowerCase() === wanted ||
        option.label.toLowerCase() === wanted,
    );
    if (exact !== undefined) return exact.key;
    const words = (s: string) =>
      s
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((w) => w.length > 0);
    const phrase = new Set(words(wanted));
    const byLabel = options.find((option) => {
      const label = words(option.label);
      return label.length > 0 && label.every((w) => phrase.has(w));
    });
    if (byLabel !== undefined) return byLabel.key;
    // "We have nothing yet" is read by the model into the option's key or
    // label (founder order 2026-10-02: no phrase lists over their words).
    const other = options.find((o) => /^other$/i.test(o.key));
    return other?.key ?? null;
  };
  switch (c.stepType) {
    case "single_select": {
      const key = typeof raw === "string" ? keyOf(raw) : null;
      return key === null ? null : { type: "SINGLE_SELECT", optionKey: key };
    }
    case "multi_select": {
      const list = asList(raw);
      const keys = [
        ...new Set(list.map(keyOf).filter((k): k is string => k !== null)),
      ];
      if (keys.length === 0) return null;
      const exclusive = new Set(c.exclusiveOptionKeys);
      const chosen = keys.some((k) => exclusive.has(k))
        ? keys.filter((k) => exclusive.has(k)).slice(0, 1)
        : keys.slice(0, c.maxSelections);
      return { type: "MULTI_SELECT", optionKeys: chosen };
    }
    case "range": {
      const number = asNumberString(raw);
      if (number === null) return null;
      const n = Number.parseFloat(number);
      if (n < Number.parseFloat(c.min) || n > Number.parseFloat(c.max)) {
        return null;
      }
      return { type: "RANGE", value: number };
    }
    case "short_text":
    case "long_text":
    case "voice_text": {
      const spoken =
        typeof raw === "string"
          ? raw.trim()
          : Array.isArray(raw)
            ? raw.join(", ")
            : "";
      // A website said aloud is words; the profile wants an address.
      const text = /\.website$/.test(step.stepKey) ? spokenUrl(spoken) : spoken;
      if (text.length === 0) return null;
      // Longer than the step holds: kept up to its limit, cut at a word,
      // rather than refused (owner principle 2026-10-21: a long answer was
      // "not recorded" and asked again).
      return { type: "TEXT", text: fitted(text, c.maxLength) };
    }
    case "confirmation":
      if (typeof raw === "boolean") {
        return { type: "CONFIRMATION", confirmed: raw };
      }
      if (
        typeof raw === "string" &&
        /^(?:yes|true|confirmed?|right)$/i.test(raw.trim())
      ) {
        return { type: "CONFIRMATION", confirmed: true };
      }
      return null;
    case "reference_select": {
      if (c.resourceType === "TAXONOMY_NODE") return null;
      const list = asList(raw);
      const ids = list
        .filter((id) => /^[0-9a-f-]{36}$/i.test(id))
        .slice(0, c.maxItems);
      return ids.length === 0
        ? null
        : {
            type: "RESOURCE_REFERENCE",
            resourceType: c.resourceType,
            resourceIds: ids,
          };
    }
    case "document_upload":
      return null;
  }
}

const HARD_EXCLUSION_STEPS: ReadonlySet<string> = new Set([
  ...INVESTOR_HARD_EXCLUSION_STEPS,
  ...Object.entries({ ...FOUNDER_INTERVIEW_CUES, ...INVESTOR_INTERVIEW_CUES })
    .filter(([, cue]) => cue.kind === "EXCLUSION")
    .map(([hardKey]) => hardKey),
]);
const SOFT_EXCLUSION_STEPS: ReadonlySet<string> = new Set([
  ...INVESTOR_SOFT_EXCLUSION_STEPS,
  ...Object.values({
    ...FOUNDER_INTERVIEW_CUES,
    ...INVESTOR_INTERVIEW_CUES,
  }).flatMap((cue) => (cue.kind === "EXCLUSION" ? [cue.softStepKey] : [])),
]);

/**
 * Whether a write to an exclusion step goes beyond what the reading of
 * their words found (owner 2026-10-25; live e2e: "we never invest in
 * gambling or tobacco" read as a firm exclusion, written as "rather not
 * see"). The boundary is the reading's, by meaning; nothing here reads a
 * word. A firm exclusion is written only where the reading found one
 * declared (now, or kept from an earlier turn); a preference is not
 * written where the reading found only a firm exclusion. Either way Q asks
 * one short question rather than choosing: hard is never picked silently.
 */
export function exclusionMeaningUnsettled(
  stepKey: string,
  stated: ReadonlySet<string> | null,
  statedEarlier: (stepKey: string) => boolean = () => false,
): boolean {
  const firm = (key: string) => stated?.has(key) === true || statedEarlier(key);
  const statedHard = [...HARD_EXCLUSION_STEPS].some(firm);
  const statedSoft = [...SOFT_EXCLUSION_STEPS].some(firm);
  if (HARD_EXCLUSION_STEPS.has(stepKey)) return !statedHard;
  if (SOFT_EXCLUSION_STEPS.has(stepKey)) return statedHard && !statedSoft;
  return false;
}

export const EXCLUSION_MEANING_REASON =
  "Nothing was saved here: their words could mean a firm exclusion (never invest, hidden from discovery) or a preference (rather not see, ranked lower), and this is not the one their words were read as. Ask them one short question which they mean, then record it in that step.";

/**
 * The journeys' exclusion lists, each paired with its sibling (G, the
 * acceptance directive of 2026-09-24).
 *
 * Declared by the journey itself: an EXCLUSION cue sits on the hard step
 * and names its soft one. Nothing here reads a step key or a word; the
 * pair is the definition's own statement that "never show me" and "I'd
 * rather not see" are two representations of one concept.
 */
type ExclusionSibling = { readonly sibling: string; readonly hard: boolean };
export const EXCLUSION_SIBLINGS: ReadonlyMap<string, ExclusionSibling> =
  new Map<string, ExclusionSibling>(
    Object.entries({ ...FOUNDER_INTERVIEW_CUES, ...INVESTOR_INTERVIEW_CUES })
      .filter(([, cue]) => cue.kind === "EXCLUSION")
      .flatMap(([hardKey, cue]) =>
        cue.kind === "EXCLUSION"
          ? [
              [hardKey, { sibling: cue.softStepKey, hard: true }] as [
                string,
                ExclusionSibling,
              ],
              [cue.softStepKey, { sibling: hardKey, hard: false }] as [
                string,
                ExclusionSibling,
              ],
            ]
          : [],
      ),
  );

/**
 * Text kept within `max` characters without cutting a word or, when one
 * ends in reach, a sentence (live 2026-10-30, Kortrijk Polder: the
 * read-back ended the investor's thesis on "…and a"). Shortened text says
 * so with an ellipsis; text within `max` is returned whole.
 */
export function wholeWordsWithin(text: string, max: number): string {
  const whole = text.trim();
  if (whole.length <= max) return whole;
  const head = whole.slice(0, max);
  const sentenceEnd = Math.max(
    head.lastIndexOf(". "),
    head.lastIndexOf("! "),
    head.lastIndexOf("? "),
  );
  if (sentenceEnd >= max / 2) return head.slice(0, sentenceEnd + 1);
  const space = head.lastIndexOf(" ");
  const words = (space > 0 ? head.slice(0, space) : head).replace(
    /[\s,;:–—-]+$/u,
    "",
  );
  return `${words}…`;
}
