import { z } from "zod";

import {
  DISCOVERY_MODES,
  CreateInvestorMandateRequestSchema,
  IDEMPOTENCY_KEY_HEADER,
  IdempotencyKeyHeaderSchema,
  INVESTOR_MANDATE_ACTIVATE_SUFFIX,
  INVESTOR_MANDATE_CLOSE_SUFFIX,
  INVESTOR_MANDATE_START_DISCOVER_SUFFIX,
  INVESTOR_MANDATES_SUFFIX,
  INVESTORS_PATH,
  InvestorMandateDtoSchema,
  InvestorMandateTransitionRequestSchema,
  MandateChequeRangeSchema,
  StartDiscoverWithMandateRequestSchema,
  StartDiscoverWithMandateResponseSchema,
  UpdateInvestorMandateRequestSchema,
  type QSubjectRef,
} from "@capital-q/contracts";
import {
  chequeRangeOf,
  InvestorMandateIdSchema,
  InvestorOrganisationIdSchema,
  startDiscoverWithMandateSoFar,
  toInvestorMandateDto,
  type InvestorMandate,
  type StartDiscoverWithMandateResult,
} from "@capital-q/investors";

import {
  defineAppAction,
  portMissing,
  defineAppActionFamily,
  refusal,
  type AnyAppAction,
  type AppActionContext,
} from "../define.js";
import type { AppActionPorts } from "../ports.js";

/**
 * Mandate (ADR 0040 checklist): the mandate form -- create, update,
 * activate, close -- each declared once with its own route, and one Q tool
 * for the form (`change_my_mandate`), prepared for the investor's approval
 * and run through the same declaration. An update Q prepared carries
 * `atLatest` and is applied to the mandate as it stands when approved;
 * activate and close take no version from Q at all.
 */

const missing = portMissing;

const serviceResult = <T>(): z.ZodType<T> => z.custom<T>();

/** The investors service owns the authorization (investor.mandate.*). */
const servicesDecide = () => Promise.resolve({ ok: true as const });

const investors = (ports: AppActionPorts) =>
  ports.investors ?? missing("investors");

const base = `${INVESTORS_PATH}/:investorOrganisationId${INVESTOR_MANDATES_SUFFIX}`;
const byId = `${base}/:mandateId`;

const Create = z
  .object({
    investorOrganisationId: InvestorOrganisationIdSchema,
    idempotencyKey: IdempotencyKeyHeaderSchema,
    input: CreateInvestorMandateRequestSchema,
  })
  .strict();
const Mandate = {
  investorOrganisationId: InvestorOrganisationIdSchema,
  mandateId: InvestorMandateIdSchema,
};
/**
 * F-29 (QA 2026-10-23): the fields being changed as the mandate held them
 * when Q prepared the card, read by the server, never said by a model.
 * The card shows before -> after; the update itself never reads them.
 */
const MandateBefore = z
  .object({
    name: z.string().max(200).nullable().optional(),
    discoveryMode: z.string().max(64).nullable().optional(),
    chequeRange: MandateChequeRangeSchema.nullable().optional(),
    minStageCode: z.string().max(64).nullable().optional(),
    maxStageCode: z.string().max(64).nullable().optional(),
    rawMandateText: z.string().max(8000).nullable().optional(),
  })
  .strict();
type MandateBefore = z.infer<typeof MandateBefore>;

const Update = z
  .object({
    ...Mandate,
    input: UpdateInvestorMandateRequestSchema,
    atLatest: z.literal(true).optional(),
    before: MandateBefore.optional(),
  })
  .strict();
const Transition = z
  .object({ ...Mandate, input: InvestorMandateTransitionRequestSchema })
  .strict();

const onInvestor = (input: {
  readonly investorOrganisationId: string;
}): readonly QSubjectRef[] => [
  {
    kind: "INVESTOR_ORGANISATION",
    investorOrganisationId: input.investorOrganisationId,
  },
];

const dto = (mandate: InvestorMandate) =>
  InvestorMandateDtoSchema.parse(toInvestorMandateDto(mandate));

const fromMandate = (params: Record<string, string>, body: unknown) => ({
  investorOrganisationId: params["investorOrganisationId"],
  mandateId: params["mandateId"],
  input: body,
});

const WORDS: Readonly<Record<string, string>> = {
  name: "Name",
  discoveryMode: "Discovery",
  minStageCode: "Earliest stage",
  maxStageCode: "Latest stage",
  rawMandateText: "In your words",
};

/** Stage and mode codes in words: "pre_seed" is "Pre-seed". */
function codeWords(code: string): string {
  const named: Readonly<Record<string, string>> = {
    pre_seed: "Pre-seed",
    seed: "Seed",
    series_a: "Series A",
    series_b: "Series B",
    series_c_plus: "Series C+",
  };
  const known = named[code];
  if (known !== undefined) return known;
  const words = code.replace(/_/gu, " ").toLowerCase();
  return `${words[0]?.toUpperCase() ?? ""}${words.slice(1)}`;
}

type Cheque = {
  readonly currency: string;
  readonly min?: string | undefined;
  readonly typical?: string | undefined;
  readonly max?: string | undefined;
};

function chequeWords(cheque: Cheque): string {
  const amount = (value: string) =>
    Number.isFinite(Number(value))
      ? Number(value).toLocaleString("en-US", { maximumFractionDigits: 2 })
      : value;
  const parts = [
    cheque.min === undefined ? null : `from ${amount(cheque.min)}`,
    cheque.typical === undefined ? null : `typically ${amount(cheque.typical)}`,
    cheque.max === undefined ? null : `up to ${amount(cheque.max)}`,
  ].filter((part): part is string => part !== null);
  return parts.length === 0
    ? cheque.currency
    : `${cheque.currency} ${parts.join(", ")}`;
}

const SCALE: Readonly<Record<string, number>> = {
  k: 3,
  thousand: 3,
  m: 6,
  mn: 6,
  mm: 6,
  million: 6,
  b: 9,
  bn: 9,
  billion: 9,
};

/**
 * An amount as they said it, in digits: "600k" is "600000", "1.5m" is
 * "1500000", "$600,000" is "600000". Shifted as text, never through a
 * float. Anything else is returned as given, for the schema to refuse.
 */
export function chequeAmountInDigits(said: string): string {
  const match =
    /^\s*[^\d\s.]{0,3}\s*(\d[\d,]*)(?:\.(\d+))?\s*(k|thousand|mn|mm|m|million|bn|b|billion)?\s*$/iu.exec(
      said,
    );
  if (match === null) return said;
  const whole = (match[1] ?? "").replace(/,/gu, "");
  const fraction = match[2] ?? "";
  const zeros = SCALE[(match[3] ?? "").toLowerCase()] ?? 0;
  const shifted =
    fraction.length <= zeros
      ? `${whole}${fraction.padEnd(zeros, "0")}`
      : `${whole}${fraction.slice(0, zeros)}.${fraction.slice(zeros)}`;
  const trimmed = shifted.replace(/^0+(?=\d)/u, "");
  return trimmed.length === 0 ? said : trimmed;
}

function chequeInDigits(range: {
  readonly currency?: string | undefined;
  readonly min?: string | undefined;
  readonly typical?: string | undefined;
  readonly max?: string | undefined;
}): Partial<Cheque> {
  const out: Record<string, string> = {};
  if (range.currency !== undefined) {
    out["currency"] = range.currency.trim().toUpperCase();
  }
  for (const part of ["min", "typical", "max"] as const) {
    const value = range[part];
    if (value !== undefined) out[part] = chequeAmountInDigits(value);
  }
  return out;
}

const CHEQUE_PART_WORDS = {
  min: "minimum cheque",
  typical: "typical cheque",
  max: "maximum cheque",
} as const;

/**
 * A cheque change that changes nothing, said to them: "Your typical cheque
 * is already USD 600,000, so nothing would change." Null when the range as
 * it stands is not known.
 */
function chequeAlreadyLine(
  said: Partial<Cheque>,
  current: Cheque | null,
): string | null {
  if (current === null) return null;
  const parts = (["min", "typical", "max"] as const).filter(
    (part) => said[part] !== undefined,
  );
  const [only] = parts;
  const value = only === undefined ? undefined : current[only];
  if (parts.length === 1 && only !== undefined && value !== undefined) {
    const amount = Number.isFinite(Number(value))
      ? Number(value).toLocaleString("en-US", { maximumFractionDigits: 2 })
      : value;
    return `Your ${CHEQUE_PART_WORDS[only]} is already ${current.currency} ${amount}, so nothing would change.`;
  }
  return `Your cheque range is already ${chequeWords(current)}, so nothing would change.`;
}

const NOT_SET = "Not set";

/**
 * The mandate's fields as the card shows them: one line per field, the
 * value approved in full (never cut), and with `before`, what it was:
 * "Earliest stage: Seed → Pre-seed".
 */
function previewOf(
  fields: Readonly<Record<string, unknown>>,
  before?: MandateBefore,
): string {
  const lines: string[] = [];
  const line = (
    label: string,
    after: string,
    was: string | null | undefined,
    known: boolean,
  ) => {
    if (!known) {
      lines.push(`${label}: ${after}`);
      return;
    }
    const shown = was ?? NOT_SET;
    lines.push(
      shown === after
        ? `${label}: ${after} (no change)`
        : `${label}: ${shown} → ${after}`,
    );
  };
  const asWords = (field: string, value: string) =>
    field === "minStageCode" ||
    field === "maxStageCode" ||
    field === "discoveryMode"
      ? codeWords(value)
      : value;
  for (const [field, label] of Object.entries(WORDS)) {
    const value = fields[field];
    if (value !== null && typeof value !== "string") continue;
    const after = value === null ? NOT_SET : asWords(field, value);
    const key = field as keyof MandateBefore;
    const was = before?.[key];
    line(
      label,
      after,
      typeof was === "string" ? asWords(field, was) : null,
      before !== undefined && key in before,
    );
  }
  const cheque = fields["chequeRange"] as Cheque | null | undefined;
  if (cheque !== undefined) {
    const was = before?.chequeRange;
    line(
      "Cheque",
      cheque === null ? NOT_SET : chequeWords(cheque),
      was === null || was === undefined ? null : chequeWords(was),
      before !== undefined && "chequeRange" in before,
    );
  }
  return lines.length === 0 ? "Nothing else changes." : lines.join("\n");
}

/** What the changed fields held, from the mandate as the server read it. */
function beforeOf(
  mandate: InvestorMandate,
  fields: Readonly<Record<string, unknown>>,
): MandateBefore {
  const held: MandateBefore = {
    name: mandate.name,
    discoveryMode: mandate.discoveryMode,
    chequeRange: chequeRangeOf(mandate),
    minStageCode: mandate.minStageCode,
    maxStageCode: mandate.maxStageCode,
    rawMandateText: mandate.rawMandateText,
  };
  return Object.fromEntries(
    Object.entries(held).filter(([field]) => fields[field] !== undefined),
  );
}

const CREATE = defineAppAction<z.infer<typeof Create>, InvestorMandate>({
  name: "investor.mandate.create",
  consequence: "COMMITMENT",
  short: "create a mandate",
  area: "mandate",
  classification: "CONSEQUENTIAL",
  does: "Creates a mandate for their investor organisation, as the mandate form does.",
  input: Create,
  output: serviceResult(),
  authorize: servicesDecide,
  run: (ports, context, input) =>
    investors(ports).createInvestorMandate({
      actor: context.actor,
      investorOrganisationId: input.investorOrganisationId,
      input: input.input,
      idempotencyKey: input.idempotencyKey,
      correlationId: context.correlationId,
    }),
  targets: onInvestor,
  card: (input) => ({
    summary: "Create a mandate",
    preview: previewOf(input.input),
  }),
  done: (out) => `Done. Your mandate "${out.name}" is created.`,
  http: {
    method: "POST",
    path: base,
    fromRequest: (params, body, headers) => ({
      investorOrganisationId: params["investorOrganisationId"],
      idempotencyKey: headers[IDEMPOTENCY_KEY_HEADER],
      input: body,
    }),
    status: 201,
    location: (out, input) =>
      `${INVESTORS_PATH}/${input.investorOrganisationId}${INVESTOR_MANDATES_SUFFIX}/${out.id}`,
    respond: dto,
  },
});

const UPDATE = defineAppAction<z.infer<typeof Update>, InvestorMandate>({
  name: "investor.mandate.update",
  consequence: "COMMITMENT",
  supersedes: true,
  short: "change the mandate",
  area: "mandate",
  classification: "CONSEQUENTIAL",
  does: "Changes their mandate's fields, as the mandate form does.",
  input: Update,
  output: serviceResult(),
  authorize: servicesDecide,
  run: async (ports, context, input) => {
    const expectedVersion =
      input.atLatest === true
        ? (
            await investors(ports).getInvestorMandate({
              actor: context.actor,
              investorOrganisationId: input.investorOrganisationId,
              mandateId: input.mandateId,
            })
          ).version
        : input.input.expectedVersion;
    return investors(ports).updateInvestorMandate({
      actor: context.actor,
      investorOrganisationId: input.investorOrganisationId,
      mandateId: input.mandateId,
      input: { ...input.input, expectedVersion },
      correlationId: context.correlationId,
    });
  },
  targets: onInvestor,
  card: (input) => ({
    summary: "Update your mandate",
    preview: previewOf(input.input, input.before),
  }),
  done: () => "Done. Your mandate is updated.",
  http: { method: "PATCH", path: byId, fromRequest: fromMandate, respond: dto },
});

function transition(operation: "ACTIVATE" | "CLOSE"): AnyAppAction {
  const activate = operation === "ACTIVATE";
  return defineAppAction<z.infer<typeof Transition>, InvestorMandate>({
    name: activate ? "investor.mandate.activate" : "investor.mandate.close",
    consequence: "COMMITMENT",
    supersedes: true,
    short: activate ? "make a mandate active" : "close a mandate",
    area: "mandate",
    classification: "CONSEQUENTIAL",
    does: activate
      ? "Makes a mandate the one their Discover feed uses, as the mandate page does."
      : "Closes a mandate, as the mandate page does; its history is kept.",
    input: Transition,
    output: serviceResult(),
    authorize: servicesDecide,
    run: (ports, context, input) =>
      investors(ports)[
        activate ? "activateInvestorMandate" : "closeInvestorMandate"
      ]({
        actor: context.actor,
        investorOrganisationId: input.investorOrganisationId,
        mandateId: input.mandateId,
        input: input.input,
        correlationId: context.correlationId,
      }),
    targets: onInvestor,
    card: () =>
      activate
        ? {
            summary: "Make this your active mandate",
            preview: "Your Discover feed will use this mandate.",
          }
        : {
            summary: "Close your mandate",
            preview:
              "This mandate stops shaping your feed. Its history is kept.",
          },
    done: (out) =>
      activate
        ? `Done. "${out.name}" is your active mandate; your feed uses it.`
        : `Done. "${out.name}" is closed.`,
    http: {
      method: "POST",
      path: `${byId}${activate ? INVESTOR_MANDATE_ACTIVATE_SUFFIX : INVESTOR_MANDATE_CLOSE_SUFFIX}`,
      fromRequest: fromMandate,
      respond: dto,
    },
  });
}

/**
 * Stage codes are reference data (taxonomy `stage`), never an enum here:
 * the shape is checked, and the investors service checks the code against
 * the taxonomy. The words name today's codes so a request in words ("pre-
 * seed to Series A") is filled as codes (follow-55).
 */
const StageCode = z
  .string()
  .regex(/^[a-z][a-z0-9_]*$/, "a lower_snake_case stage code")
  .max(64);
const STAGE_WORDS = "pre_seed, seed, series_a, series_b, series_c_plus";

const MandateTool = z
  .object({
    // Optional (follow-55, Zino live 2026-10-04: "make sure I invest in
    // pre-seed to Series A, save that" was refused as REQUIRED_INPUT_NOT_SAID
    // because nobody says "update"): a change to fields is an UPDATE.
    operation: z
      .enum(["CREATE", "UPDATE", "ACTIVATE", "CLOSE"])
      .optional()
      .describe(
        "CREATE a new mandate (needs name); UPDATE fields (the default: leave it out for a change to fields); ACTIVATE it so their feed uses it; CLOSE it.",
      ),
    mandateId: z
      .string()
      .max(64)
      .optional()
      .describe(
        "Which mandate, exactly as a tool gave it. Omit for their current one.",
      ),
    name: z.string().max(120).optional(),
    discoveryMode: z.enum(DISCOVERY_MODES).optional(),
    chequeRange: z
      .object({
        currency: z
          .string()
          .max(3)
          .optional()
          .describe("ISO currency; omit when they did not say one."),
        min: z.string().max(32).optional(),
        typical: z.string().max(32).optional(),
        max: z.string().max(32).optional(),
      })
      .strict()
      .optional()
      .describe(
        "Every cheque size (minimum, usual or typical, maximum, currency) is changed here and nowhere else, as decimal strings (600k is 600000). Give only the parts they named: the rest is kept.",
      ),
    minStageCode: StageCode.optional().describe(
      `The earliest stage they invest at, one of: ${STAGE_WORDS}. "Pre-seed to Series A" is pre_seed to series_a.`,
    ),
    maxStageCode: StageCode.optional().describe(
      `The latest stage they invest at, one of: ${STAGE_WORDS}.`,
    ),
    rawMandateText: z
      .string()
      .max(8000)
      .optional()
      .describe("Their mandate in their own words."),
  })
  .strict();

/**
 * Which mandate a change is about. An id the model supplied is input,
 * never proof (founder live 2026-09-28: it passed the organisation's own
 * id as the mandate's): only a mandate on their own list is named;
 * otherwise their active one, else their draft.
 */
async function whichMandate(
  ports: AppActionPorts,
  context: AppActionContext,
  investorOrganisationId: z.infer<typeof InvestorOrganisationIdSchema>,
  named: string | undefined,
) {
  const page = await ports.investors
    ?.listInvestorMandates({
      actor: context.actor,
      investorOrganisationId,
      limit: 20,
    })
    .catch(() => null);
  const items = page?.items ?? [];
  return (
    (named === undefined
      ? undefined
      : items.find((item) => item.id === named)) ??
    items.find((item) => item.status === "ACTIVE") ??
    items.find((item) => item.status === "DRAFT") ??
    null
  );
}

const StartDiscover = z
  .object({
    investorOrganisationId: InvestorOrganisationIdSchema,
    idempotencyKey: IdempotencyKeyHeaderSchema,
    input: StartDiscoverWithMandateRequestSchema,
  })
  .strict();

/**
 * "Show me companies now" (owner 2026-10-28), moved from the web
 * (2026-12-04) so a phone takes the same step: with no active mandate and
 * exactly one draft, that draft becomes active; otherwise nothing changes
 * and the outcome says why (the investors package's rule). The person's
 * own tap on Discover is the declaration. Q has no separate tool for it:
 * Q activates a mandate through change_my_mandate (ACTIVATE), on a card
 * the person approves.
 */
const START_DISCOVER = defineAppAction<
  z.infer<typeof StartDiscover>,
  StartDiscoverWithMandateResult
>({
  name: "investor.mandate.start_discover",
  consequence: "COMMITMENT",
  short: "start Discover with the mandate",
  area: "mandate",
  classification: "CONSEQUENTIAL",
  does: "Switches Discover on with the mandate defined so far: their one draft becomes active when none is, as Discover's button does.",
  input: StartDiscover,
  output: serviceResult(),
  authorize: servicesDecide,
  run: (ports, context, input) =>
    startDiscoverWithMandateSoFar(investors(ports), {
      actor: context.actor,
      investorOrganisationId: input.investorOrganisationId,
      correlationId: context.correlationId,
    }),
  targets: onInvestor,
  card: () => ({
    summary: "Start Discover with your mandate so far",
    preview:
      "If you have one draft mandate and none active, it becomes active and your Discover feed uses it.",
  }),
  done: (out) =>
    out.outcome === "ACTIVATED"
      ? "Done. Your mandate is active; your feed uses it."
      : out.outcome === "ALREADY_ACTIVE"
        ? "Your feed already uses your active mandate."
        : out.outcome === "SEVERAL_DRAFTS"
          ? "You have several draft mandates: choose which to use in your setup first."
          : "You have no mandate yet: define one in your setup first.",
  succeeded: (out) =>
    out.outcome === "ACTIVATED" || out.outcome === "ALREADY_ACTIVE",
  http: {
    method: "POST",
    path: `${base}${INVESTOR_MANDATE_START_DISCOVER_SUFFIX}`,
    fromRequest: (params, body, headers) => ({
      investorOrganisationId: params["investorOrganisationId"],
      idempotencyKey: headers[IDEMPOTENCY_KEY_HEADER],
      input: body,
    }),
    respond: (out) => StartDiscoverWithMandateResponseSchema.parse(out),
  },
  viaTool: "change_my_mandate",
});

const MANDATE_FAMILY: readonly AnyAppAction[] = defineAppActionFamily<
  z.infer<typeof MandateTool>
>({
  name: "investor.mandate.change",
  consequence: "COMMITMENT",
  supersedes: true,
  short: "change their mandate",
  area: "mandate",
  does: "Creates, changes, activates or closes their investor organisation's mandate, as the mandate form does.",
  members: {
    CREATE,
    UPDATE,
    ACTIVATE: transition("ACTIVATE"),
    CLOSE: transition("CLOSE"),
  },
  tool: {
    name: "change_my_mandate",
    description:
      "Prepares a change to their own investor organisation's mandate, as the mandate form makes it: create one, update name, discoveryMode, chequeRange, minStageCode, maxStageCode or rawMandateText, activate it, or close it. Every cheque size change (minimum, usual or typical, maximum, currency) is this tool's chequeRange, never propose_profile_answer_change. Sectors, geographies, business models, criteria, founder preferences and exclusions are propose_profile_answer_change. Nothing changes until they approve exactly it.",
    input: MandateTool,
    references: {},
    scopes: ["INVESTOR_PROFILE", "INVESTOR_MANDATE"],
    purposes: ["INVESTOR_QUESTION", "ACTION_PREPARATION", "GENERAL_QUESTION"],
    eval: {
      say: [
        "Change my usual cheque size to 600k.",
        "We now invest from pre-seed to Series A, update the mandate.",
      ],
    },
    toCanonical: async (tool, context, ports) => {
      const own = await ports
        .ownInvestorOrganisationId?.(context.actor)
        .catch(() => null);
      if (own === null || own === undefined) return null;
      const investorOrganisationId = InvestorOrganisationIdSchema.parse(own);
      const { operation: said, mandateId, ...fields } = tool;
      const operation = said ?? "UPDATE";
      const filled: Record<string, unknown> = Object.fromEntries(
        Object.entries(fields).filter(([, value]) => value !== undefined),
      );
      // Live recheck 651a3bd50 T9: "600k" said as an amount is 600000.
      if (fields.chequeRange !== undefined) {
        filled["chequeRange"] = chequeInDigits(fields.chequeRange);
      }
      if (operation === "UPDATE" && Object.keys(filled).length === 0) {
        // Live 2026-10-14: a mandate described in business models, customer
        // types, green flags and exclusions reached this tool with nothing
        // it owns, and the empty update surfaced as a contract error. Name
        // the tool that does own those answers so Q can use it instead.
        // Guidance for Q's answer (guard run 2026-10-25): the right tool is
        // named, loaded and used in the same turn; never said as it stands.
        return refusal(
          "None of that is a mandate field this changes (name, discovery mode, cheque range, stages or the mandate in their own words). Sectors, geographies, business models, customer types, founder preferences, green flags and exclusions are changed with propose_profile_answer_change.",
          { forModel: true },
        );
      }
      if (operation === "CREATE") {
        if (
          fields.chequeRange !== undefined &&
          fields.chequeRange.currency === undefined
        ) {
          return refusal("Which currency are those cheque sizes in?");
        }
        return {
          operation,
          input: {
            investorOrganisationId,
            idempotencyKey: context.idempotencyKey,
            input: filled,
          },
        };
      }
      const mandate = await whichMandate(
        ports,
        context,
        investorOrganisationId,
        mandateId,
      );
      if (mandate === null) {
        return refusal("You have no mandate to change yet: create one first.");
      }
      const which = { investorOrganisationId, mandateId: mandate.id };
      if (operation !== "UPDATE") {
        return { operation, input: { ...which, input: {} } };
      }
      // The card's before: the full mandate, as this person may read it.
      // Unreadable: the card shows the new values alone.
      const full = await Promise.resolve()
        .then(() =>
          ports.investors?.getInvestorMandate({
            actor: context.actor,
            investorOrganisationId,
            mandateId: mandate.id,
          }),
        )
        .catch(() => null);
      // QA F-93 (24 Oct 2026): "add Ghana to my mandate" came here with the
      // mandate's own words unchanged (geographies are not this tool's), and
      // the card read "(no change)". A change that changes nothing is never
      // prepared; Q is told which tool owns what was asked.
      // Live 15 Nov (D8): "make my typical cheque $300,000" arrived as a
      // range with only `typical`, and the approved update replaced the
      // whole range, wiping the minimum and maximum. A partial range in the
      // same currency keeps every part the person did not mention, so the
      // card shows and approval binds the full range that will be stored.
      // Live recheck 651a3bd50 T9: "my usual cheque size to 600k" names no
      // currency; it is the mandate's own, or asked for when unreadable.
      const currentCheque =
        full === null || full === undefined ? null : chequeRangeOf(full);
      const saidCheque = filled["chequeRange"] as
        Partial<Cheque> | null | undefined;
      if (
        saidCheque !== undefined &&
        saidCheque !== null &&
        saidCheque.currency === undefined
      ) {
        if (currentCheque === null) {
          return refusal("Which currency is that cheque size in?");
        }
        filled["chequeRange"] = {
          ...saidCheque,
          currency: currentCheque.currency,
        };
      }
      const partialCheque =
        filled["chequeRange"] !== undefined &&
        filled["chequeRange"] !== null &&
        typeof filled["chequeRange"] === "object" &&
        (!("min" in filled["chequeRange"]) ||
          !("max" in filled["chequeRange"]) ||
          !("typical" in filled["chequeRange"]));
      // Leaving out the minimum or maximum would wipe it; a range that names
      // both may go ahead without a readable mandate (typical is optional).
      const missesBound =
        partialCheque &&
        (!("min" in (filled["chequeRange"] as object)) ||
          !("max" in (filled["chequeRange"] as object)));
      if (partialCheque) {
        const current =
          full === null || full === undefined ? null : chequeRangeOf(full);
        if ((full === null || full === undefined) && missesBound) {
          return refusal(
            "I couldn't read their current cheque range, so I can't change one part of it without risking the rest. Ask for the full range (from, typically, up to) or try again.",
            { forModel: true },
          );
        }
        const said = filled["chequeRange"] as Cheque;
        if (current !== null && current.currency === said.currency) {
          filled["chequeRange"] = { ...current, ...said };
        }
      }
      if (full !== null && full !== undefined) {
        const before = beforeOf(full, filled);
        const unchanged = Object.entries(filled).every(
          ([field, value]) =>
            field in before &&
            JSON.stringify(before[field as keyof MandateBefore] ?? null) ===
              JSON.stringify(value ?? null),
        );
        if (unchanged) {
          // T9: a cheque change that changes nothing is said plainly to
          // them, with the value as it stands ("it's already 600,000").
          const already =
            saidCheque !== undefined && saidCheque !== null
              ? chequeAlreadyLine(saidCheque, currentCheque)
              : null;
          if (already !== null) return refusal(already);
          return refusal(
            "Nothing would change: the mandate already says that. If they asked to add or remove a sector, geography, business model, customer type, founder preference, green flag or exclusion, prepare it with propose_profile_answer_change instead.",
            { forModel: true },
          );
        }
      }
      return {
        operation,
        input: {
          ...which,
          input: { ...filled, expectedVersion: mandate.version },
          atLatest: true as const,
          ...(full === null || full === undefined
            ? {}
            : { before: beforeOf(full, filled) }),
        },
      };
    },
  },
});

export const MANDATE_ACTIONS: readonly AnyAppAction[] = [
  ...MANDATE_FAMILY,
  START_DISCOVER,
];
