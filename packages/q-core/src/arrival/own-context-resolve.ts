import type {
  MyOrganisationDto,
  QOnboardingState,
  QOwnJourney,
} from "@capital-q/contracts";

import {
  companyFromMemberships,
  type ArrivalOwnContext,
} from "./own-context.js";

/**
 * Who the person acts as, and where their setup stands: the one rule the
 * web's pages, the arrival briefing and a phone (`GET /v1/q/me/context`)
 * share (mobile phase 2, owner 4 Dec 2026). Pure: every read is injected
 * by the caller under the person's own token, and every read it leads to
 * is authorised again by its owner, so nothing here is authority.
 *
 * Absence and failure are kept apart (CQ-VERIFY-001): only an answer the
 * Capital Q API itself gave can mean "absent"; a dropped connection, a
 * 401 or a 5xx means "could not be asked", so NONE is then marked
 * `unavailable` and never read as "nobody".
 */

export type ContextLookup<T> =
  | { readonly status: "FOUND"; readonly value: T }
  | { readonly status: "ABSENT" }
  | { readonly status: "UNAVAILABLE" };

/** One short pause before a lookup asks once more. */
export const CONTEXT_RETRY_AFTER_MS = 300;

export type OwnContextReads = {
  /** The founder journey's current session; throws when there is none. */
  readonly founderJourney: () => Promise<{
    readonly session: {
      readonly subject: { readonly type: string; readonly id: string } | null;
    };
  }>;
  /** Their memberships; null when they could not be read. */
  readonly myOrganisations: () => Promise<readonly MyOrganisationDto[] | null>;
  /** A company's canonical name; null when it could not be read. */
  readonly companyName: (companyId: string) => Promise<string | null>;
  /** The investor organisation they act for; throws when there is none. */
  readonly currentInvestor: () => Promise<{
    readonly id: string;
    readonly displayName: string | null;
  }>;
  /** True only for an answer meaning "absent" (not found, no context). */
  readonly isAbsence: (error: unknown) => boolean;
  readonly wait: (ms: number) => Promise<void>;
};

/** A read, asked once more after a beat unless the owner said absent. */
export async function lookupOnce<T>(
  read: () => Promise<T>,
  isAbsence: (error: unknown) => boolean,
  wait: (ms: number) => Promise<void>,
): Promise<ContextLookup<T>> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return { status: "FOUND", value: await read() };
    } catch (error: unknown) {
      if (isAbsence(error)) return { status: "ABSENT" };
      if (attempt >= 1) return { status: "UNAVAILABLE" };
      await wait(CONTEXT_RETRY_AFTER_MS);
    }
  }
}

/**
 * A founder's company (F11/F23): the one their memberships name first
 * (a firm they act for means no company), else the company their founder
 * journey is bound to.
 */
export async function founderContextLookup(
  reads: OwnContextReads,
): Promise<ContextLookup<ArrivalOwnContext>> {
  const [journey, mine] = await Promise.all([
    lookupOnce(reads.founderJourney, reads.isAbsence, reads.wait),
    reads.myOrganisations(),
  ]);
  const member = companyFromMemberships(mine);
  if (member === "FIRM") return { status: "ABSENT" };
  if (member !== null) {
    return {
      status: "FOUND",
      value: {
        kind: "FOUNDER",
        companyId: member.companyId,
        label: member.label,
      },
    };
  }
  if (journey.status !== "FOUND") return journey;
  const subject = journey.value.session.subject;
  if (subject === null || subject.type !== "COMPANY") {
    return { status: "ABSENT" };
  }
  // The name is a label only: not knowing it never loses the context.
  const label = await reads.companyName(subject.id).catch(() => null);
  return {
    status: "FOUND",
    value: { kind: "FOUNDER", companyId: subject.id, label },
  };
}

/** The investor organisation they act for. */
export async function investorContextLookup(
  reads: OwnContextReads,
): Promise<ContextLookup<ArrivalOwnContext>> {
  const found = await lookupOnce(
    reads.currentInvestor,
    reads.isAbsence,
    reads.wait,
  );
  return found.status !== "FOUND"
    ? found
    : {
        status: "FOUND",
        value: {
          kind: "INVESTOR",
          investorOrganisationId: found.value.id,
          label: found.value.displayName,
        },
      };
}

/** A founder's company first, then an investor's organisation, else NONE. */
export function composeOwnContext(
  founder: ContextLookup<ArrivalOwnContext>,
  investor: ContextLookup<ArrivalOwnContext>,
): ArrivalOwnContext {
  if (founder.status === "FOUND") return founder.value;
  if (investor.status === "FOUND") return investor.value;
  return founder.status === "UNAVAILABLE" || investor.status === "UNAVAILABLE"
    ? { kind: "NONE", unavailable: true }
    : { kind: "NONE" };
}

export async function resolveOwnContextFrom(
  reads: OwnContextReads,
): Promise<ArrivalOwnContext> {
  const [founder, investor] = await Promise.all([
    founderContextLookup(reads),
    investorContextLookup(reads),
  ]);
  return composeOwnContext(founder, investor);
}

/** One journey's current setup session, as read (or the read's failure). */
export type JourneyView = {
  readonly journey: QOwnJourney;
  readonly view:
    | {
        readonly status: "fulfilled";
        readonly value: {
          readonly session: {
            readonly status: string;
            readonly startedAt: string;
          };
        };
      }
    | { readonly status: "rejected"; readonly reason: unknown };
};

/**
 * Their journey from setup alone: the earliest session in one of
 * `statuses` (an abandoned one does not count).
 */
export function ownJourneyOf(
  views: readonly JourneyView[],
  statuses: readonly string[] = ["ACTIVE", "COMPLETED"],
): QOwnJourney | null {
  let first: { journey: QOwnJourney; at: number } | null = null;
  for (const { journey, view } of views) {
    if (view.status !== "fulfilled") continue;
    if (!statuses.includes(view.value.session.status)) continue;
    const at = Date.parse(view.value.session.startedAt);
    if (first === null || at < first.at) first = { journey, at };
  }
  return first?.journey ?? null;
}

/** The context's journey, else the one their setup started. */
export function journeyOf(
  context: ArrivalOwnContext,
  views: readonly JourneyView[] | null,
): QOwnJourney | null {
  if (context.kind === "FOUNDER") return "founder";
  if (context.kind === "INVESTOR") return "investor";
  return views === null ? null : ownJourneyOf(views);
}

/**
 * Where their setup stands. A completed setup is DONE; an active one of
 * their own journey is UNFINISHED unless they already work in an
 * organisation someone else owns (an invited member is set up); a failed
 * read other than "none" makes it UNKNOWN; with no setup at all, a person
 * with a context is DONE and anyone else NEW.
 */
export async function onboardingStateOf(input: {
  /** Both journeys' current sessions; null when they could not be asked. */
  readonly views: readonly JourneyView[] | null;
  /** True when a failed read was the owner's "there is none". */
  readonly isNone: (reason: unknown) => boolean;
  readonly organisations: () => Promise<readonly MyOrganisationDto[]>;
  readonly context: () => Promise<ArrivalOwnContext>;
}): Promise<QOnboardingState> {
  const { views } = input;
  if (views === null) return { kind: "UNKNOWN" };
  let active: QOwnJourney | null = null;
  let failed = false;
  for (const { journey, view } of views) {
    if (view.status === "fulfilled") {
      if (view.value.session.status === "COMPLETED") return { kind: "DONE" };
      if (
        view.value.session.status === "ACTIVE" &&
        active === null &&
        ownJourneyOf(views) === journey
      ) {
        active = journey;
      }
    } else if (!input.isNone(view.reason)) {
      failed = true;
    }
  }
  if (active !== null) {
    const mine = await input.organisations();
    if (mine.some((organisation) => organisation.role !== "OWNER")) {
      return { kind: "DONE" };
    }
    return { kind: "UNFINISHED", journey: active };
  }
  if (failed) return { kind: "UNKNOWN" };
  const context = await input.context();
  return context.kind === "NONE" ? { kind: "NEW" } : { kind: "DONE" };
}
