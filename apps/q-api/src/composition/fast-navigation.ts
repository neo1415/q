import { randomUUID } from "node:crypto";

import {
  CorrelationIdSchema,
  QRunIdSchema,
  QClientActionToolResultSchema,
  type CorrelationId,
  type PermittedContextPlan,
  type QFastNavigationResponse,
  type QRunId,
} from "@capital-q/contracts";
import {
  createRoundTripCounter,
  withRoundTripCounter,
} from "@capital-q/database";
import { askerSideOf } from "@capital-q/model-gateway/q";
import type { Logger } from "@capital-q/observability";
import type { ContextFirewallPort, QToolPort } from "@capital-q/q-runtime";
import {
  documentNamedExactly,
  documentShortcutOf,
  namedRecordShortcutOf,
  resolveFastNavigation,
  type DocumentAsk,
  type OpenRecordIntent,
} from "@capital-q/q-specialists";
import type { ActorContext } from "@capital-q/security";
import { z } from "zod";

/** The part of list_my_documents' output the document shortcut reads. */
const OwnDocumentsSchema = z.object({
  items: z.array(
    z.object({ artifactId: z.string(), title: z.string(), type: z.string() }),
  ),
});

/**
 * RECOVERY-2026-10 (C, founder 2026-10-09: "stupid fast"): the fast path's
 * server side. No model, no run: a page by its name is code alone; a
 * record by its name gets the Context Firewall's own plan for this person
 * (nothing broader than their own conversation) and goes through
 * open_page's own authorize step, exactly as the answer's resolver does.
 * So the screen can move in tens of milliseconds, and never to anything
 * the person could not open by hand.
 */
export type FastNavigationResolver = (
  actor: ActorContext,
  text: string,
  /** Lane 7: what the screen shows, as input (never proof). */
  screen?: { readonly companyId?: string | undefined },
) => Promise<QFastNavigationResponse>;

type OwnRelationships = {
  readonly items: readonly {
    readonly counterpart: { readonly name: string };
  }[];
} | null;

/** How long one person's prepared reading context is reused. */
export const FAST_NAVIGATION_PREPARED_MS = 20_000;
const PREPARED_PEOPLE_MAX = 500;
const OPENED_MAX = 32;

/**
 * R3 (coordinator, hosted: /navigation/resolve took ~2 s with no model
 * call): one person's reading context, prepared once and shared. The voice
 * line reads the same sentence as it streams (partials, then the final,
 * then the delegation's own words) -- each read used to plan the firewall,
 * list their relationships and run open_page again. Now the first read
 * prepares them (concurrent reads share the same promises) and the later
 * ones, including the final words, answer from it.
 *
 * Bounded in time, and never past the plan's own revalidateAfter, so a
 * revoked grant is honoured within seconds; the page Q opens still
 * authorises the person itself.
 */
type Prepared = {
  readonly at: number;
  readonly runId: QRunId;
  readonly correlationId: CorrelationId;
  readonly plan: Promise<PermittedContextPlan | null>;
  readonly own: Promise<OwnRelationships>;
  readonly opened: Map<string, Promise<OpenRecordIntent | null>>;
};

export function createFastNavigation(dependencies: {
  readonly firewall: ContextFirewallPort;
  readonly tools: QToolPort;
  readonly ownRelationships:
    ((actor: ActorContext) => Promise<OwnRelationships>) | undefined;
  /**
   * Batch 13: the side their membership puts them on (server-side). The
   * plan's mandate scope stands in only where this is absent or null.
   */
  readonly askerSide?:
    | ((actor: ActorContext) => Promise<"FOUNDER" | "INVESTOR" | null>)
    | undefined;
  /** Q-NAV: their membership's role, for the organisation screens. */
  readonly organisationRole?:
    | ((actor: ActorContext) => Promise<"OWNER" | "ADMIN" | "MEMBER" | null>)
    | undefined;
  readonly logger?: Logger | undefined;
  readonly now?: (() => number) | undefined;
  /** Wall clock for the prepared context's freshness (tests). */
  readonly clock?: (() => number) | undefined;
}): FastNavigationResolver {
  const now = dependencies.now ?? (() => performance.now());
  const clock = dependencies.clock ?? Date.now;
  const prepared = new Map<string, Prepared>();
  // Everything that shapes the plan: a different membership is a
  // different person for this purpose.
  const keyOf = (actor: ActorContext) =>
    [
      actor.tenantId,
      actor.userId,
      actor.organisationId ?? "",
      actor.membershipId ?? "",
    ].join(":");
  const fresh = (one: Prepared) =>
    clock() - one.at < FAST_NAVIGATION_PREPARED_MS;

  const preparedFor = (actor: ActorContext): Prepared => {
    const key = keyOf(actor);
    const known = prepared.get(key);
    if (known !== undefined && fresh(known)) return known;
    const runId = QRunIdSchema.parse(randomUUID());
    const correlationId = CorrelationIdSchema.parse(`cor_${randomUUID()}`);
    const plan = dependencies.firewall
      .plan({ actor, runId, correlationId, capability: "ANSWER", subjects: [] })
      .then((decision) =>
        decision.outcome === "AUTHORISED" ? decision.plan : null,
      )
      .catch(() => null);
    const own = (
      dependencies.ownRelationships?.(actor) ?? Promise.resolve(null)
    ).catch(() => null);
    const next: Prepared = {
      at: clock(),
      runId,
      correlationId,
      plan,
      own,
      opened: new Map(),
    };
    prepared.delete(key);
    prepared.set(key, next);
    while (prepared.size > PREPARED_PEOPLE_MAX) {
      const oldest = prepared.keys().next().value;
      if (oldest === undefined) break;
      prepared.delete(oldest);
    }
    return next;
  };

  /** The plan, unless its own revalidation time has passed. */
  const planNow = async (
    context: Prepared,
  ): Promise<PermittedContextPlan | null> => {
    const plan = await context.plan;
    if (plan === null) return null;
    const until = Date.parse(plan.revalidateAfter);
    return Number.isFinite(until) && until <= clock() ? null : plan;
  };

  /** One tool's client action for this person, or null (refused, none, several). */
  const openWith = async (
    context: Prepared,
    actor: ActorContext,
    tool: string,
    args: Record<string, unknown>,
  ): Promise<OpenRecordIntent | null> => {
    const granted = await planNow(context);
    if (granted === null) return null;
    const outcome = await dependencies.tools.execute(
      { callId: `q-fast-${tool}`, name: tool, arguments: args },
      {
        actor,
        runId: context.runId,
        correlationId: context.correlationId,
        capability: "ANSWER",
        plan: granted,
        focus: { areas: [], tools: [tool] },
      },
    );
    if (!outcome.result.ok) return null;
    // Anything but an opened document (NONE, WHICH_ONE, ON_REQUEST) is
    // not this path's to say: the screen gets nothing, not even a name.
    const read = QClientActionToolResultSchema.safeParse(outcome.result.data);
    return read.success && read.data.clientAction.kind === "OPEN_RECORD_PAGE"
      ? read.data.clientAction
      : null;
  };

  /** The title and type of one document Q made for them (list_my_documents). */
  const ownDocument = async (
    context: Prepared,
    actor: ActorContext,
    id: string,
  ): Promise<{ readonly title: string; readonly type: string } | null> => {
    const granted = await planNow(context);
    if (granted === null) return null;
    const outcome = await dependencies.tools.execute(
      {
        callId: "q-fast-list_my_documents",
        name: "list_my_documents",
        arguments: { limit: 20 },
      },
      {
        actor,
        runId: context.runId,
        correlationId: context.correlationId,
        capability: "ANSWER",
        plan: granted,
        focus: { areas: [], tools: ["list_my_documents"] },
      },
    );
    if (!outcome.result.ok) return null;
    const listed = OwnDocumentsSchema.safeParse(outcome.result.data);
    if (!listed.success) return null;
    return (
      listed.data.items.find(
        (item) => item.artifactId.toLowerCase() === id.toLowerCase(),
      ) ?? null
    );
  };

  /**
   * Lane 7: a document by its name, among those the person may open: one
   * Q made for them (open_page DOCUMENT) and the company's data room
   * (open_company_document), both through their own authorize steps.
   * Exactly one match opens; one in each is Q's to ask about.
   */
  const documentOpener =
    (context: Prepared, actor: ActorContext, companyId: string | undefined) =>
    async (ask: DocumentAsk): Promise<OpenRecordIntent | null> => {
      const key = `DOC:${ask.company ?? companyId ?? ""}:${ask.document.toLowerCase()}`;
      const known = context.opened.get(key);
      if (known !== undefined) return known;
      const opening = (async () => {
        const [made, dataRoom] = await Promise.all([
          ask.company === null
            ? openWith(context, actor, "open_page", {
                page: "DOCUMENT",
                name: ask.document,
              }).catch(() => null)
            : Promise.resolve(null),
          openWith(context, actor, "open_company_document", {
            document: ask.document,
            ...(ask.company !== null
              ? { company: ask.company }
              : companyId === undefined
                ? {}
                : { companyId }),
          }).catch(() => null),
        ]);
        if (made !== null && dataRoom !== null) return null;
        // Audit item 1: before the reading, only the document whose own
        // title or type is the one asked opens (a near name the tools
        // matched by meaning is the reader's).
        if (dataRoom !== null)
          return documentNamedExactly(ask.document, { title: dataRoom.title })
            ? dataRoom
            : null;
        if (made === null) return null;
        const own = await ownDocument(context, actor, made.id);
        return own !== null && documentNamedExactly(ask.document, own)
          ? made
          : null;
      })().catch(() => null);
      context.opened.set(key, opening);
      while (context.opened.size > OPENED_MAX) {
        const oldest = context.opened.keys().next().value;
        if (oldest === undefined) break;
        context.opened.delete(oldest);
      }
      return opening;
    };

  return async (actor, text, screen = {}) => {
    const started = now();
    const ms = () => Math.max(0, Math.round(now() - started));
    const counter = createRoundTripCounter();
    return withRoundTripCounter(counter, async () => {
      const asksForDocument = documentShortcutOf(text) !== null;
      const asksForRecord =
        asksForDocument || namedRecordShortcutOf(text) !== null;
      // A page by name needs no plan and no reads at all.
      const known = prepared.get(keyOf(actor));
      const reused = known !== undefined && fresh(known);
      const context = asksForRecord ? preparedFor(actor) : null;
      const side =
        context === null
          ? "FOUNDER"
          : ((await (
              dependencies.askerSide?.(actor) ?? Promise.resolve(null)
            ).catch(() => null)) ??
            askerSideOf({ plan: (await planNow(context)) ?? { scopes: [] } }));
      const role = dependencies.organisationRole;
      const decided = await resolveFastNavigation({
        text,
        side,
        ...(role === undefined ? {} : { organisationRole: () => role(actor) }),
        ...(context === null
          ? {}
          : { openDocument: documentOpener(context, actor, screen.companyId) }),
        counterpartNames: async () =>
          ((context === null ? null : await context.own)?.items ?? []).map(
            (item) => item.counterpart.name,
          ),
        open: (page, name): Promise<OpenRecordIntent | null> => {
          if (context === null) return Promise.resolve(null);
          const key = `${page}:${name.trim().toLowerCase()}`;
          const opened = context.opened.get(key);
          if (opened !== undefined) return opened;
          const opening = (async (): Promise<OpenRecordIntent | null> => {
            const granted = await planNow(context);
            if (granted === null) return null;
            const outcome = await dependencies.tools.execute(
              {
                callId: `q-fast-open-${page.toLowerCase()}`,
                name: "open_page",
                arguments: { page, name },
              },
              {
                actor,
                runId: context.runId,
                correlationId: context.correlationId,
                capability: "ANSWER",
                plan: granted,
                focus: { areas: [], tools: ["open_page"] },
              },
            );
            if (!outcome.result.ok) return null;
            const read = QClientActionToolResultSchema.safeParse(
              outcome.result.data,
            );
            return read.success &&
              read.data.clientAction.kind === "OPEN_RECORD_PAGE"
              ? read.data.clientAction
              : null;
          })().catch(() => null);
          context.opened.set(key, opening);
          while (context.opened.size > OPENED_MAX) {
            const oldest = context.opened.keys().next().value;
            if (oldest === undefined) break;
            context.opened.delete(oldest);
          }
          return opening;
        },
      });
      // R3: how many of their own names the record was matched against
      // (a LEAVE_TO_Q on hosted could not be told apart from an empty set).
      const candidates =
        context === null ? null : ((await context.own)?.items.length ?? 0);
      dependencies.logger?.info(
        {
          outcome: decided.kind,
          record: asksForRecord,
          document: asksForDocument,
          candidates,
          prepared: asksForRecord && reused,
          dbRoundTrips: counter.count,
          // Local diagnosis only (CQ_ROUND_TRIP_TRACE=1): where they went.
          ...(Object.keys(counter.sites).length === 0
            ? {}
            : { dbRoundTripSites: counter.sites }),
          ms: ms(),
        },
        "q fast navigation resolved",
      );
      return decided.kind === "NAVIGATE"
        ? { kind: "NAVIGATE", intent: decided.intent, ms: ms() }
        : { kind: "LEAVE_TO_Q", ms: ms() };
    });
  };
}
