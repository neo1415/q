import { z } from "zod";

import type {
  CorrelationId,
  KnownErrorCode,
  QKnowledgeScopeKind,
  QSubjectRef,
  QTaskClass,
} from "@capital-q/contracts";
import type { OnboardingActor } from "@capital-q/onboarding";
import type { ActorContext } from "@capital-q/security";

import type { AppActionPorts } from "./ports.js";
import type { ReferenceKind } from "./references.js";

/**
 * ADR 0040 (Proposed): one declaration per user-initiated action.
 *
 * The declaration is the action: its canonical input, the authorize step
 * the screen's route already applied, the service call, how Q may take it
 * (READ / INSTANT / CONSEQUENTIAL, which needs the person's approval), and
 * the words on the approval card. The HTTP route (apps/api) and the Q tool
 * (q-tools) are generated from it, so neither can drift from the other:
 * whatever the screen does, Q does the same way, as the same person.
 *
 * Q never calls HTTP: its tool runs in-process through the same service,
 * typed and authorised (CLAUDE.md tool rules). Fields typed as references
 * accept a name as the person said it; one shared coercion resolves it.
 */

export type AppActionClass = "READ" | "INSTANT" | "CONSEQUENTIAL";

/** Versioned source reading, never an action acknowledgement or approval. */
export type AppActionReading = {
  readonly v: 1;
  readonly subject: {
    readonly kind: "GATEQ_SUBMISSION";
    readonly gatewayId: string;
    readonly applicationId: string;
    readonly reference: string;
    readonly submittedAt: string;
    readonly dossierSchemaVersion:
      "gateq-dossier.v1" | "gateq-dossier.v2" | null;
  };
  readonly text: string;
  readonly sources: readonly {
    readonly factId: string;
    readonly transcriptSeq: number | null;
    /**
     * Slice 3: where the fact came from (the application's interview, the
     * form, a document, the company profile), never assumed to be "the
     * application".
     */
    readonly sourceKind:
      "APPLICATION_STATEMENT" | "FORM" | "DOCUMENT" | "COMPANY_PROFILE";
  }[];
};

/** Who is acting and under which key. A route and a tool both build one. */
export type AppActionContext = {
  readonly actor: ActorContext;
  /** Idempotency: the client's event id on a screen, derived from the run for Q. */
  readonly idempotencyKey: string;
  readonly correlationId: CorrelationId;
  readonly surface: "SCREEN" | "Q";
  /**
   * Recovery D-07: what Q sent is marked as Q's. Set only by trusted
   * server code when Q acts: the approved card's action id, or the
   * delegation (or standing instruction) Q acted under. A message carrying
   * either shows the other side it was sent by Q (viaQ).
   */
  readonly qActionId?: string | undefined;
  readonly qDelegationId?: string | undefined;
  /**
   * A8: the person's own messages in this conversation (latest first), set
   * only by trusted server code when Q prepares an action from the run's
   * conversation. An action that records what they said checks a quote
   * against these words, never against a model's account of them. Absent:
   * no conversation (a screen, or code acting on its own).
   */
  readonly theirWords?: readonly string[] | undefined;
  /**
   * ADR 0081 (owner decision 105): set only by q-tools, when this action
   * runs at once under the founder's-own-statement delegation (no card),
   * after every scope check there passed. Absent: an approved card or the
   * screen, as before.
   */
  readonly ownStatement?: true | undefined;
  /**
   * What Q itself said earlier in this conversation (a few messages, most
   * recent last), verbatim from the stored messages; set only by trusted
   * server code. ADR 0081: binds "undo that" or a correction to the
   * figure Q said it recorded here, never to a model's account of it.
   */
  readonly qWords?: readonly string[] | undefined;
};

/**
 * ADR 0081 (owner decision 105), narrowing CLAUDE.md's "material
 * Q-extracted facts require confirmation" and Prepare -> Recommend ->
 * Human Approval -> Execute for one case only: the founder's own direct
 * statement, in this turn, about their own company. A CONSEQUENTIAL action
 * that declares this may run at once, with no card, when q-tools has
 * checked the rest of the scope (a clear reading of the turn, a founder
 * member of that company, server-side) and `stated` holds for this exact
 * input. Anything else falls back to the card.
 */
export type OwnStatementDelegation<In, Out, ToolIn> = {
  /** The company the statement is about (the founder-member check's). */
  readonly companyOf: (input: In) => string | null;
  /**
   * Whether this input is the person's own statement in this turn's own
   * words (and, for an undo or correction, bound to what Q said it
   * recorded here). Code's check, never the model's word alone.
   */
  readonly stated: (
    input: In,
    tool: ToolIn,
    turn: {
      readonly latestUserText: string;
      readonly qWords: readonly string[];
    },
    ports: AppActionPorts,
    context: AppActionContext,
  ) => Promise<boolean>;
  /** What identifies the statement for its idempotency key. */
  readonly keyOf: (input: In) => unknown;
  /** Q's line once it ran: what was recorded, exactly, and how to undo it. */
  readonly recorded: (out: Out, input: In) => string;
};

export type AppActionVerdict =
  | { readonly ok: true }
  | {
      readonly ok: false;
      /** Plain words for Q; a route answers the one 404 for every refusal. */
      readonly reason: string;
    };

/** A success status a route answers; 202 when work was started, 204 with no body. */
export type AppActionStatus = 200 | 201 | 202 | 204;

export type AppActionHttp<In, Out> = {
  readonly method: "POST" | "PUT" | "PATCH" | "DELETE";
  /** The route's own path, with :params. Never a catch-all. */
  readonly path: string;
  /**
   * The canonical input from the URL params, the body and the headers
   * (all still unknown; a header such as Idempotency-Key is input too).
   */
  readonly fromRequest: (
    params: Record<string, string>,
    body: unknown,
    headers: Readonly<Record<string, string | string[] | undefined>>,
  ) => unknown;
  /** The success status the route always answered with (default 200). */
  readonly status?:
    AppActionStatus | ((out: Out) => AppActionStatus) | undefined;
  /** The Location of what it created, for a 201. */
  readonly location?: ((out: Out, input: In) => string) | undefined;
  /** The wire answer, in the route's existing response contract. */
  readonly respond: (out: Out, input: In, ports: AppActionPorts) => unknown;
  /** The idempotency key the screen sent, from the parsed input. */
  readonly idempotencyKeyOf?: ((input: In) => string) | undefined;
  /**
   * An outcome the route answers as a problem (RFC 9457), with the code
   * and the person's words; null: it succeeded.
   */
  readonly problem?:
    | ((
        out: Out,
      ) => { readonly code: KnownErrorCode; readonly detail: string } | null)
    | undefined;
  /** An outcome the route answers as a 404 (a refusal that must not leak). */
  readonly notFound?: ((out: Out) => boolean) | undefined;
};

export type AppActionTool<In, ToolIn> = {
  /** The provider name the model sees, e.g. save_company. */
  readonly name: string;
  readonly description: string;
  /** What the model fills: names allowed where `references` says so. */
  readonly input: z.ZodType<ToolIn>;
  /** Fields that name a record; each may be an id or a name as said. */
  readonly references: Partial<Record<keyof ToolIn & string, ReferenceKind>>;
  /**
   * From the model's input (references already resolved to ids) to the
   * canonical input; may read through the ports (e.g. their own company).
   * Null: not theirs to act on.
   */
  readonly toCanonical: (
    input: ToolIn,
    context: AppActionContext,
    ports: AppActionPorts,
  ) => Promise<In | AppActionRefusal | null>;
  /**
   * Whether it can apply to them at all right now, before Q reads its
   * inputs from their words (an answer to an open question, with none
   * open). False: Q's reader is not offered it this turn. Absent: always.
   */
  readonly applies?:
    | ((context: AppActionContext, ports: AppActionPorts) => Promise<boolean>)
    | undefined;
  /**
   * A check only Q's path needs before preparing a card, in the person's
   * words (a handle already taken): the screen's route gets the service's
   * own answer instead. Null: nothing to refuse.
   */
  readonly refuse?:
    | ((
        input: In,
        ports: AppActionPorts,
        context: AppActionContext,
      ) => Promise<string | null>)
    | undefined;
  /**
   * The conversation scopes it is offered under (any of them): a founder's
   * conversation is not offered an investor organisation's tools. Default:
   * every conversation of their own.
   */
  readonly scopes?: readonly QKnowledgeScopeKind[] | undefined;
  /**
   * The kinds of turn it is offered on. A run offers at most
   * MODEL_TOOLS_MAX tools, ranked by how few purposes each serves, so a
   * tool declared for every purpose is the first one cut. Default: all.
   */
  readonly purposes?: readonly QTaskClass[] | undefined;
  /**
   * A8: what the person TELLS Q about their own organisation (a figure
   * they reached), which can come with any turn: offered on every turn
   * whose plan holds their own organisation, whatever the turn's focus.
   * Only for an action whose purposes name their own organisation's turn
   * alone. Absent: false.
   */
  readonly offeredOnOwnTurns?: boolean | undefined;
  /**
   * A rare setting (a GateQ gateway's colour, pausing it): offered only
   * when the turn names it -- then on any purpose its scopes allow -- and
   * never in an offer that does not, so it never pushes a purpose's own
   * tool past the model's bound. Absent: false.
   */
  readonly offeredWhenNamed?: boolean | undefined;
  /**
   * Offered only on a turn about it (named, or its area in the turn's
   * focus), never in an offer the reader did not focus, so a tool that
   * matters only where its screen's work is never pushes a purpose's own
   * tool past the model's bound. Absent: false.
   */
  readonly offeredInArea?: boolean | undefined;
  /**
   * How a person asks for it, for the parity eval (scripts/evals/q-parity):
   * two phrasings, `{name}` standing for the record it names. The eval adds
   * a misheard variant of the name itself.
   */
  readonly eval: {
    readonly say: readonly [string, string];
    /** The kind of record `{name}` is filled from on the eval account. */
    readonly names?: ReferenceKind | undefined;
    /**
     * A refusal that is the right answer on an eval account whose state
     * does not allow the action (a case-insensitive pattern Q's answer
     * matches): it passes instead of a prepared card. Never a product
     * rule; the eval only.
     */
    readonly orSays?: string | undefined;
  };
};

export type AppActionCard = {
  readonly summary: string;
  readonly preview: string;
};

/**
 * Names for the approval card, resolved by the composition for the card's
 * first target as the proposing person may see it. Null: not known (the
 * card still reads, without a name).
 */
export type AppActionCardNames = {
  readonly counterpart: string | null;
};

const RELATIONSHIP_ID = z.string().uuid();

/**
 * The relationship an action acts in, as its card's target: what the
 * Approval Engine binds and names (and refuses without). An id that is not
 * a relationship id has none, and the engine refuses the card.
 */
export function relationshipTarget(id: string): readonly QSubjectRef[] {
  return RELATIONSHIP_ID.safeParse(id).success
    ? [{ kind: "RELATIONSHIP", relationshipId: id }]
    : [];
}

/** ADR 0043: what is never delegated to Q on its own. */
export const APP_ACTION_CONSEQUENCES = [
  "TERMS",
  "MONEY",
  "COMMITMENT",
  // ADR 0083: showing the company's own figures to investors.
  "DISCLOSURE",
] as const;
export type AppActionConsequence = (typeof APP_ACTION_CONSEQUENCES)[number];

export type AppActionDefinition<In, Out, ToolIn = In> = {
  /** Stable, dotted: the Approval Engine's action type is `app.<name>`. */
  readonly name: string;
  /** The area the migration checklist sizes by (pitch, discovery, ...). */
  readonly area: string;
  readonly classification: AppActionClass;
  /** One line for the capability registry and the parity doc. */
  readonly does: string;
  /**
   * 3-5 words for the turn reader's grouped action list ("save a
   * company"). Optional: absent, it is derived from `does`.
   */
  readonly short?: string | undefined;
  readonly input: z.ZodType<In>;
  readonly output: z.ZodType<Out>;
  /** The route's own authorize step: the same check, whoever calls. */
  readonly authorize: (
    ports: AppActionPorts,
    context: AppActionContext,
    input: In,
  ) => Promise<AppActionVerdict>;
  /** The one service call. */
  readonly run: (
    ports: AppActionPorts,
    context: AppActionContext,
    input: In,
  ) => Promise<Out>;
  /** The canonical records it acts on: the approval binds to them (CONSEQUENTIAL). */
  readonly targets: (input: In) => readonly QSubjectRef[];
  /**
   * A setter: a newer waiting value for the same target replaces the older
   * card (lead 2026-10-03). Absent: additive, cards coexist.
   */
  readonly supersedes?: boolean | undefined;
  /**
   * What a setter sets, when its targets do not say it (a folder of a
   * company): supersede compares this, so a newer card replaces only the
   * card for the same resource (G-D23 follow-up).
   */
  readonly supersedeKey?: ((input: In) => string) | undefined;
  /**
   * ADR 0043: terms, money or a commitment. Never taken by Q on its own
   * under a standing instruction, whatever the grant says: always an
   * explicit yes on its card.
   */
  readonly consequence?: AppActionConsequence | undefined;
  /** What the approval card says (CONSEQUENTIAL), and Q's line after. */
  readonly card: (input: In, names?: AppActionCardNames) => AppActionCard;
  /**
   * Outward only (something the other side receives): Q's line once the
   * card is prepared, from the exact input -- the drafted text in full and
   * "Ready to send", never "Not saved yet" (coordinator 2026-10-23).
   * Absent: the card's summary and "Not saved yet".
   */
  readonly proposed?: ((input: In, summary: string) => string) | undefined;
  /**
   * The card's counterpart by name when its input names no target the
   * composition can name (an interest or a request by id): read through
   * the action's own service, as the proposing person, from their own
   * inbox. Null: not theirs or not found, and the card reads without one.
   */
  readonly counterpartOf?:
    | ((
        ports: AppActionPorts,
        actor: ActorContext,
        input: In,
      ) => Promise<string | null>)
    | undefined;
  /**
   * Q's sentence once it ran (INSTANT) or ran on approval. `names` holds
   * the display names of the references Q resolved, by tool field.
   */
  readonly done: (
    out: Out,
    input: In,
    names: Readonly<Record<string, string>>,
  ) => string;
  /** Authorized READ data for reasoning, separate from the short action receipt. */
  readonly reading?:
    ((out: Out, input: In) => AppActionReading | undefined) | undefined;
  /** Whether it did what was asked (a refusal can be an outcome). Default: yes. */
  readonly succeeded?: ((out: Out) => boolean) | undefined;
  readonly http?: AppActionHttp<In, Out> | undefined;
  /**
   * The Q tool generated from this declaration. Absent while the area's
   * hand-written tool still serves Q (`legacyTool` names it); migrating the
   * tool is the second step for that area.
   */
  readonly tool?: AppActionTool<In, ToolIn> | undefined;
  /** The hand-written Q tool that still does this for Q, until migrated. */
  readonly legacyTool?: string | undefined;
  /** ADR 0081: the one scoped delegation that runs it with no card. */
  readonly ownStatement?: OwnStatementDelegation<In, Out, ToolIn> | undefined;
  /**
   * The generated tool of the family this action belongs to: one tool for
   * one form's operations (create, update, close...), each still its own
   * declaration and route. Set by `defineAppActionFamily`.
   */
  readonly viaTool?: string | undefined;
  /**
   * The capability that does this for Q when no tool does: a turn-reader
   * hand (`hand.set_visibility`, the reader owner's to retire) or an offer
   * of the screen (`offer.chat_block`: the person's own act, never one Q
   * takes for them). A full capability id from the registry.
   */
  readonly qCapability?: `hand.${string}` | `offer.${string}` | undefined;
};

/**
 * Nothing to act on, said in the person's words (no Q Card yet, no raise
 * yet): Q says why rather than "not available".
 *
 * `forModel` (guard run, 2026-10-25, runs fafa6adf, 3b7da40d): the words
 * guide Q's own answer ("give them the draft…") and are never said to the
 * person; the turn is answered in full instead. Words for the person and
 * words for the model are two kinds, never mixed in one string.
 */
export type AppActionRefusal = {
  readonly refused: string;
  readonly forModel?: true | undefined;
};

export function refusal(
  words: string,
  options: { readonly forModel?: true } = {},
): AppActionRefusal {
  return options.forModel === true
    ? { refused: words, forModel: true }
    : { refused: words };
}

export function isRefusal(value: unknown): value is AppActionRefusal {
  if (typeof value !== "object" || value === null) return false;
  const keys = Object.keys(value);
  return (
    "refused" in value &&
    typeof value.refused === "string" &&
    keys.every((key) => key === "refused" || key === "forModel") &&
    (!("forModel" in value) || value.forModel === true)
  );
}

/**
 * An authorize step that checks the resource before Q shows its card (lead
 * 2026-10-09: never a card the person cannot act on -- not theirs, or no
 * longer open). On the screen the service's own check decides, as before:
 * a screen retry of an answer already given must reach the service's
 * idempotent replay, not a 404 from "no longer open".
 */
export function cardOnlyIf<In>(
  check: (
    ports: AppActionPorts,
    context: AppActionContext,
    input: In,
  ) => Promise<boolean>,
  reason: string,
): (
  ports: AppActionPorts,
  context: AppActionContext,
  input: In,
) => Promise<AppActionVerdict> {
  return async (ports, context, input) => {
    if (context.surface !== "Q") return { ok: true };
    const allowed = await check(ports, context, input).catch(() => false);
    return allowed ? { ok: true } : { ok: false, reason };
  };
}

/** Erased for the registry; per-action types stay with the action (as q-tools does). */
export type AnyAppAction = AppActionDefinition<unknown, unknown, unknown>;

/**
 * The prepared line for something the other side receives (coordinator
 * 2026-10-23): what it is, the drafted text in full when there is one, and
 * that it is ready to send -- never "Not saved yet", a profile edit's words.
 */
export function readyToSendLine(summary: string, text: string | null): string {
  const what = summary.trim().replace(/[.\s]+$/u, "");
  const quoted =
    text === null || text.trim() === "" ? "" : `: "${text.trim()}"`;
  return `${what}${quoted}. Ready to send: approve on the card, or tell me what to change.`;
}

/**
 * D23 (live 15 Nov 2026): the title a waiting outward draft is listed
 * under, so three cards to one person do not all read "Message Ajopot":
 * the summary, then the draft's first words; with no words, the day it
 * was prepared. The words are the preview's first paragraph (a shared
 * document's note follows a blank line).
 */
export const LISTED_DRAFT_WORDS = 6;

export function listedDraftTitle(
  summary: string,
  draft: string | null,
  preparedAt: string,
): string {
  const what = summary.trim().replace(/[.\s]+$/u, "");
  const words = (draft ?? "")
    .split(/\n\s*\n/u)[0]
    ?.trim()
    .split(/\s+/u)
    .filter((word) => word !== "");
  if (words !== undefined && words.length > 0) {
    const shown = words.slice(0, LISTED_DRAFT_WORDS).join(" ");
    return words.length > LISTED_DRAFT_WORDS
      ? `${what}: ${shown.replace(/[,;:.!?]+$/u, "")}…`
      : `${what}: ${shown}`;
  }
  const at = new Date(preparedAt);
  if (Number.isNaN(at.getTime())) return what;
  const day = at.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
  return `${what}, prepared ${day}`;
}

export function defineAppAction<In, Out, ToolIn = In>(
  definition: AppActionDefinition<In, Out, ToolIn>,
): AnyAppAction {
  return Object.freeze(definition) as unknown as AnyAppAction;
}

/** The capability id the registry lists for what does this for Q. */
export function qCapabilityId(
  action: Pick<AnyAppAction, "tool" | "viaTool" | "legacyTool" | "qCapability">,
): string | null {
  if (action.qCapability !== undefined) return action.qCapability;
  const tool = qToolName(action);
  return tool === null ? null : `tool.${tool}`;
}

/** The Q tool that does an action: its own, its family's, or a hand tool. */
export function qToolName(
  action: Pick<AnyAppAction, "tool" | "viaTool" | "legacyTool">,
): string | null {
  return action.tool?.name ?? action.viaTool ?? action.legacyTool ?? null;
}

/**
 * The Q tools code may take a declared action with, one by one: an
 * action's own tool, or the hand-written proposer that still serves a
 * Prepare -> Approve action (`legacyTool` named `propose_*`, which
 * prepares the card and says PREPARED). Other hand tools (the onboarding
 * interview's) keep their own loop; a family's shared tool (`viaTool`)
 * takes an operation, not one action.
 */
export function appActionToolNames(
  actions: readonly Pick<
    AnyAppAction,
    "tool" | "legacyTool" | "classification"
  >[],
): string[] {
  return [
    ...new Set(
      actions.flatMap((action) => {
        if (action.tool !== undefined) return [action.tool.name];
        const legacy = action.legacyTool;
        return legacy !== undefined &&
          action.classification === "CONSEQUENTIAL" &&
          legacy.startsWith("propose_")
          ? [legacy]
          : [];
      }),
    ),
  ];
}

/** What a family's tool prepares: one member, by operation, with its input. */
export type AppActionFamilyInput = {
  readonly operation: string;
  readonly input: unknown;
};

/**
 * One Q tool for one form's operations (ADR 0040). Each operation stays its
 * own declaration -- its own route, authorize step and service call -- and
 * the family is the one action Q prepares: `{ operation, input }`, checked
 * against that member's own input and run through that member, so the
 * screen and Q still share every step. Why one tool, not one per member: a
 * run offers at most MODEL_TOOLS_MAX tools, and a form's operations are
 * one thing to the person ("my raise").
 */
export function defineAppActionFamily<ToolIn>(definition: {
  readonly name: string;
  /** 3-5 words for the reader's compact list. */
  readonly short?: string | undefined;
  readonly area: string;
  readonly does: string;
  readonly members: Readonly<Record<string, AnyAppAction>>;
  readonly tool: AppActionTool<AppActionFamilyInput, ToolIn>;
  /** The family's own card: a setter (see AppActionDefinition.supersedes). */
  readonly supersedes?: boolean | undefined;
  /** ADR 0043: the family's consequence (see AppActionDefinition). */
  readonly consequence?: AppActionConsequence | undefined;
}): readonly AnyAppAction[] {
  const operations = Object.keys(definition.members);
  const memberOf = (operation: string): AnyAppAction => {
    const member = definition.members[operation];
    if (member === undefined)
      throw new Error(`APP_ACTION_OPERATION:${operation}`);
    return member;
  };
  const input = z
    .object({ operation: z.string(), input: z.unknown() })
    .strict()
    .transform((value, context) => {
      const member = definition.members[value.operation];
      if (member === undefined) {
        context.addIssue({
          code: "custom",
          message: `expected one of ${operations.join(", ")}`,
          path: ["operation"],
        });
        return z.NEVER;
      }
      const parsed = member.input.safeParse(value.input);
      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
          context.addIssue({
            code: "custom",
            message: issue.message,
            path: ["input", ...issue.path],
          });
        }
        return z.NEVER;
      }
      return { operation: value.operation, input: parsed.data };
    });
  const family = defineAppAction<AppActionFamilyInput, unknown, ToolIn>({
    name: definition.name,
    ...(definition.short === undefined ? {} : { short: definition.short }),
    area: definition.area,
    classification: "CONSEQUENTIAL",
    does: definition.does,
    input,
    output: z.unknown(),
    authorize: (ports, context, value) =>
      memberOf(value.operation).authorize(ports, context, value.input),
    run: (ports, context, value) =>
      memberOf(value.operation).run(ports, context, value.input),
    targets: (value) => memberOf(value.operation).targets(value.input),
    card: (value, names) => memberOf(value.operation).card(value.input, names),
    done: (out, value, names) =>
      memberOf(value.operation).done(out, value.input, names),
    tool: definition.tool,
    ...(definition.supersedes === true ? { supersedes: true } : {}),
    ...(definition.consequence === undefined
      ? {}
      : { consequence: definition.consequence }),
  });
  return [
    family,
    ...Object.values(definition.members).map((member) =>
      Object.freeze({ ...member, viaTool: definition.tool.name }),
    ),
  ];
}

/**
 * What a deployment says when the service behind an action isn't composed
 * on it: "<feature> isn't available on this deployment yet", never a 500.
 * By port, in the person's words.
 */
const FEATURES: Readonly<Partial<Record<keyof AppActionPorts, string>>> = {
  memoryCorrection: "Correcting what Q remembers",
  dataExports: "Downloading your data",
  capital: "Your raise",
  capitalRounds: "Rounds",
  commitments: "Commitments",
  deal: "Deal close",
  chat: "Chat",
  chatSafety: "Blocking and reporting in chat",
  companies: "Company profiles",
  connections: "Connection requests",
  documentUploads: "Document uploads",
  documentUploadLimits: "Document uploads",
  google: "Google",
  interests: "Expressing interest",
  investors: "Investor profiles",
  notificationSettings: "Notification settings",
  people: "Your profile",
  pitchUploads: "Pitch videos",
  profileImages: "Profile photos",
  publicIdentity: "Q Cards",
  reviews: "Reviews",
  schedule: "Calls and reminders",
  verification: "Verification",
  visibility: "Sharing",
  kyb: "Business verification",
  onboarding: "Setup",
  onboardingNudges: "Setup reminders",
  team: "Teams",
};

/** An action's service is not composed on this deployment. */
export class AppActionPortMissingError extends Error {
  readonly port: keyof AppActionPorts;
  readonly detail: string;
  constructor(port: keyof AppActionPorts) {
    super(`APP_ACTION_PORT_MISSING:${String(port)}`);
    this.name = "AppActionPortMissingError";
    this.port = port;
    this.detail = `${FEATURES[port] ?? "That"} isn't available on this deployment yet.`;
  }
}

export function portMissing(port: keyof AppActionPorts): never {
  throw new AppActionPortMissingError(port);
}

/**
 * A person-scoped action: one a person takes before (or without) an
 * organisation, such as their own onboarding answers. Its route is
 * generated under the onboarding actor (the person, and their
 * organisation's context when they have one), never an organisation's
 * actor context; it has no Q tool of its own: Q takes these through the
 * onboarding loop's tools (`legacyTool`) or offers the screen.
 */
export type PersonActionContext = {
  /** The person, and their organisation's context when they have one. */
  readonly person: OnboardingActor;
  readonly correlationId: CorrelationId;
};

export type PersonActionDefinition<In, Out> = {
  readonly name: string;
  readonly short: string;
  readonly area: string;
  readonly classification: AppActionClass;
  readonly does: string;
  readonly input: z.ZodType<In>;
  readonly output: z.ZodType<Out>;
  /** The one service call; the service authorises the person. */
  readonly run: (
    ports: AppActionPorts,
    context: PersonActionContext,
    input: In,
  ) => Promise<Out>;
  readonly http: AppActionHttp<In, Out>;
  readonly legacyTool?: string | undefined;
  readonly qCapability?: `hand.${string}` | `offer.${string}` | undefined;
};

export type AnyPersonAction = PersonActionDefinition<unknown, unknown>;

export function definePersonAction<In, Out>(
  definition: PersonActionDefinition<In, Out>,
): AnyPersonAction {
  return Object.freeze(definition) as unknown as AnyPersonAction;
}
