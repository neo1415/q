import { z } from "zod";

/**
 * Who the signed-in person is acting as, as one Q API read (mobile phase 2,
 * owner 4 Dec 2026). A phone asks this first, before any screen, exactly as
 * every web page resolved it on the server: a founder's canonical company,
 * an investor's organisation, or neither; which journey is theirs; and
 * whether their setup is done, unfinished, new or not known.
 *
 * The person's own, by the verified token: nothing in the request names an
 * actor, a tenant or an organisation. Nothing in the answer is authority:
 * every read it leads to is authorised again by its owner.
 *
 * `GET /v1/q/me/context`
 */
export const Q_ME_CONTEXT_PATH = "/v1/q/me/context" as const;

const Label = z.string().max(1_000).nullable();

/**
 * The context. NONE with `unavailable` means Capital Q could not be asked,
 * so "no context" is not known to be true (unknown stays unknown).
 */
export const QOwnContextSchema = z.discriminatedUnion("kind", [
  z
    .object({
      kind: z.literal("FOUNDER"),
      companyId: z.string().uuid(),
      label: Label,
    })
    .strict(),
  z
    .object({
      kind: z.literal("INVESTOR"),
      investorOrganisationId: z.string().uuid(),
      label: Label,
    })
    .strict(),
  z
    .object({
      kind: z.literal("NONE"),
      unavailable: z.literal(true).optional(),
    })
    .strict(),
]);
export type QOwnContext = z.infer<typeof QOwnContextSchema>;

export const QOwnJourneySchema = z.enum(["founder", "investor"]);
export type QOwnJourney = z.infer<typeof QOwnJourneySchema>;

/**
 * Where their setup stands. UNKNOWN: Capital Q could not say, so a client
 * neither sends them to setup nor treats it as done.
 */
export const QOnboardingStateSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("DONE") }).strict(),
  z
    .object({ kind: z.literal("UNFINISHED"), journey: QOwnJourneySchema })
    .strict(),
  z.object({ kind: z.literal("NEW") }).strict(),
  z.object({ kind: z.literal("UNKNOWN") }).strict(),
]);
export type QOnboardingState = z.infer<typeof QOnboardingStateSchema>;

/**
 * Where somebody who has just signed in goes (owner 2026-10-16; page
 * loaders item 5): Home; the workspace chooser, for somebody with more
 * than one workspace who has not picked one on this device; or the welcome,
 * set for the journey chosen at registration (null: Q asks which).
 */
export const QArrivalDecisionSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("CHOOSE_WORKSPACE") }).strict(),
  z.object({ kind: z.literal("HOME") }).strict(),
  z
    .object({
      kind: z.literal("WELCOME"),
      journey: QOwnJourneySchema.nullable(),
    })
    .strict(),
]);
export type QArrivalDecision = z.infer<typeof QArrivalDecisionSchema>;

/**
 * What only the device knows, for `arrival`. Nothing here names a person,
 * a company or an organisation, and nothing is authority.
 */
export const QMeContextQuerySchema = z
  .object({
    /** "1": the person already picked a workspace on this device. */
    workspaceChosen: z.enum(["0", "1"]).optional(),
    /** "1": they came back to the welcome on purpose. */
    again: z.enum(["0", "1"]).optional(),
    /**
     * The journey a sign-up path carried (a Google sign-up, which has no
     * sign-up fields); the account's own choice wins over it.
     */
    journey: QOwnJourneySchema.optional(),
  })
  .strict();
export type QMeContextQuery = z.infer<typeof QMeContextQuerySchema>;

/** `GET /v1/q/me/context`, with what the device knows. */
export function qMeContextPath(query: QMeContextQuery = {}): string {
  const search = new URLSearchParams();
  if (query.workspaceChosen !== undefined) {
    search.set("workspaceChosen", query.workspaceChosen);
  }
  if (query.again !== undefined) search.set("again", query.again);
  if (query.journey !== undefined) search.set("journey", query.journey);
  const text = search.toString();
  return text.length === 0 ? Q_ME_CONTEXT_PATH : `${Q_ME_CONTEXT_PATH}?${text}`;
}

export const QMeContextSchema = z
  .object({
    context: QOwnContextSchema,
    /** Their journey: the context's, else the first setup they started. */
    journey: QOwnJourneySchema.nullable(),
    onboarding: QOnboardingStateSchema,
    /**
     * Where they go on arrival, from the query's device facts (absent
     * ones: not chosen, not again). Optional for an older Q API.
     */
    arrival: QArrivalDecisionSchema.optional(),
  })
  .strict();
export type QMeContext = z.infer<typeof QMeContextSchema>;
