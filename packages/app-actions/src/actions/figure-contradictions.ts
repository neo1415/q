import { z } from "zod";

import {
  SettleFigureContradictionRequestSchema,
  SettleFigureContradictionResponseSchema,
  type SettleFigureContradictionResponse,
} from "@capital-q/contracts";
import {
  figureContradictionGroups,
  figureContradictionOf,
  figureContradictionSettled,
  figureLabelOf,
  settleFigureContradiction,
  STATED_FIGURE_METRIC_CODES,
  STATED_FIGURE_METRICS,
  statedFigureAmountWords,
  statedFigureDateWords,
  statedFigurePeriod,
  type FigureContradictionSettlement,
} from "@capital-q/evidence";
import type { ActorContext } from "@capital-q/security";

import {
  defineAppAction,
  portMissing,
  refusal,
  type AppActionContext,
} from "../define.js";
import type { AppActionPorts } from "../ports.js";

/**
 * A8 remainder: a founder settles their own company's figures that
 * disagree (the same metric and date, different values, from what they
 * told Q, their deck or a public page). One declaration: the screen's
 * route and Q's tool, which only prepares a card the founder approves
 * exactly (Prepare -> Recommend -> Human Approval -> Execute).
 *
 * Settling writes revisions only, through the Evidence services: the
 * value they keep stays CURRENT and every other value becomes SUPERSEDED
 * with the reason in its history; or both stand, marked CONTRADICTORY.
 * No value is changed and nothing is deleted. Code never picks a side.
 * The approval binds to the exact readings shown: if any changed since,
 * nothing is written.
 */

const evidence = (ports: AppActionPorts) =>
  ports.figureContradictions ?? portMissing("figureContradictions");

const SettleInput = z
  .object({
    companyId: z.string().uuid(),
    claimIds: SettleFigureContradictionRequestSchema.shape.claimIds,
    keep: SettleFigureContradictionRequestSchema.shape.keep,
  })
  .strict()
  .refine(
    (input) => input.keep === null || input.claimIds.includes(input.keep),
    {
      message: "keep must be one of the readings",
      path: ["keep"],
    },
  )
  .refine((input) => new Set(input.claimIds).size === input.claimIds.length, {
    message: "each reading once",
    path: ["claimIds"],
  });
type SettleInput = z.infer<typeof SettleInput>;

const PERIOD = /^(\d{4})-(0[1-9]|1[0-2])(?:-(0[1-9]|[12]\d|3[01]))?$/u;

const SettleTool = z
  .object({
    metric: z
      .enum(STATED_FIGURE_METRIC_CODES)
      .describe(
        "Which of their company's figures disagree: MRR, ARR, REVENUE, BURN, CASH, RUNWAY, GROSS_MARGIN, CUSTOMERS, USERS or CHURN.",
      ),
    period: z
      .string()
      .regex(PERIOD)
      .nullable()
      .describe(
        "The month (YYYY-MM) or day (YYYY-MM-DD) the figures are for, null when the figures have no date.",
      ),
    keepAmount: z
      .number()
      .finite()
      .min(0)
      .nullable()
      .describe(
        "The value they say is right, as a plain number (120000); null when they want both figures to stand.",
      ),
  })
  .strict();
type SettleToolInput = z.infer<typeof SettleTool>;

async function ownCompany(
  ports: AppActionPorts,
  actor: ActorContext,
): Promise<string | null> {
  return ports.ownCompanyId === undefined
    ? null
    : await ports.ownCompanyId(actor).catch(() => null);
}

/**
 * The open disagreement holding exactly these readings, read as the actor.
 * Evidence reads a company's claims only for the organisation that owns
 * it; where the composition knows their company, it must also be that one.
 */
async function ownContradiction(
  ports: AppActionPorts,
  actor: ActorContext,
  input: SettleInput,
) {
  const port = ports.figureContradictions;
  if (port === undefined) return null;
  if (
    ports.ownCompanyId !== undefined &&
    (await ownCompany(ports, actor)) !== input.companyId
  ) {
    return null;
  }
  return figureContradictionOf(
    port,
    actor,
    input.companyId,
    input.claimIds,
  ).catch(() => null);
}

/** "USD 120,000 as your MRR for October 2026 (USD 110,000 kept in its history)" */
async function settlementWords(
  ports: AppActionPorts,
  actor: ActorContext,
  input: SettleInput,
): Promise<string | null> {
  const group = await ownContradiction(ports, actor, input);
  if (group === null) return null;
  const label = figureLabelOf(group.claimKey);
  const date = statedFigureDateWords(group.asOf);
  const what = `${label}${date === "undated" ? "" : ` ${date}`}`;
  const values = [
    ...new Set(group.claims.map(({ value }) => statedFigureAmountWords(value))),
  ];
  if (input.keep === null) {
    return `your ${what}: ${values.join(" and ")} both stand`;
  }
  const kept = group.claims.find(({ claim }) => claim.id === input.keep);
  if (kept === undefined) return null;
  const keptWords = statedFigureAmountWords(kept.value);
  const others = values.filter((words) => words !== keptWords);
  return `${keptWords} as your ${what} (${others.join(" and ")} kept in its history as superseded)`;
}

const respond = (
  out: FigureContradictionSettlement,
): SettleFigureContradictionResponse =>
  SettleFigureContradictionResponseSchema.parse({
    outcome: out.outcome,
    keptClaimId: out.keptClaimId,
    revised: out.revised,
  });

export const SETTLE_FIGURE_CONTRADICTION = defineAppAction<
  SettleInput,
  FigureContradictionSettlement,
  SettleToolInput
>({
  name: "company.figure.settle",
  short: "settle conflicting figures",
  area: "records",
  classification: "CONSEQUENTIAL",
  does: "Settles different values recorded for one of their own company's figures on one date: the value they choose stays, the others are kept in its history as superseded; or both stand, marked as conflicting. Nothing is deleted.",
  input: SettleInput,
  output: z.custom<FigureContradictionSettlement>(),
  authorize: async (ports, context, input) =>
    (await ownContradiction(ports, context.actor, input)) === null &&
    !(await settledBefore(ports, context.actor, input))
      ? {
          ok: false,
          reason:
            "Those figures aren't waiting to be settled on your company's record.",
        }
      : { ok: true },
  run: (ports, context, input) =>
    settleFigureContradiction(evidence(ports), {
      actor: context.actor,
      companyId: input.companyId,
      claimIds: input.claimIds,
      keep: input.keep,
      correlationId: context.correlationId,
    }),
  targets: (input) => [{ kind: "COMPANY", companyId: input.companyId }],
  counterpartOf: (ports, actor, input) =>
    settlementWords(ports, actor, input).catch(() => null),
  card: (input, names) => ({
    summary:
      names?.counterpart == null
        ? input.keep === null
          ? "Let both figures stand"
          : "Keep one figure"
        : input.keep === null
          ? `Let ${names.counterpart}`
          : `Keep ${names.counterpart}`,
    preview:
      input.keep === null
        ? "Both values stay on your company's record, marked as conflicting, so neither is treated as settled. Nothing is deleted. It's private to your company."
        : "The value you keep stays your company's figure. The other value is not deleted or changed: it stays in your company's history, marked as superseded. It's private to your company.",
  }),
  done: (out) =>
    out.outcome === "CHANGED"
      ? "Those figures changed since you looked, so nothing was settled. Look at them again."
      : out.outcome === "ALREADY_SETTLED"
        ? "Those figures were already settled that way, so nothing changed."
        : out.outcome === "BOTH_STAND"
          ? "Both figures stand, marked as conflicting. Nothing was deleted."
          : "Settled. The value you kept is your company's figure; the other stays in its history as superseded.",
  succeeded: (out) => out.outcome !== "CHANGED",
  http: {
    method: "POST",
    path: "/v1/companies/:companyId/figure-contradictions/settle",
    fromRequest: (params, body) => ({
      ...(typeof body === "object" && body !== null ? body : {}),
      companyId: params["companyId"],
    }),
    problem: (out) =>
      out.outcome === "CHANGED"
        ? {
            code: "VERSION_CONFLICT",
            detail:
              "Those figures changed since you looked, so nothing was settled. Look at them again.",
          }
        : null,
    respond,
  },
  tool: {
    name: "propose_settle_company_figures",
    description:
      'For a founder, about their own company: when two different values are recorded for the same figure and date (Q said they conflict) and they say which is right ("October MRR was 120k, not 110k") or that both should stand, prepare it for their approval. Never to record a new figure (use propose_company_figure) or to withdraw one with no other value (use propose_withdraw_company_claim). Nothing changes until they approve exactly this card; nothing is deleted, the other value stays in the history.',
    input: SettleTool,
    references: {},
    scopes: ["COMPANY_PROFILE"],
    purposes: ["OWN_COMPANY_QUESTION"],
    eval: {
      say: [
        "Our October MRR was 120k, not 110k: keep 120k.",
        "Let both October MRR figures stand for now.",
      ],
    },
    toCanonical: async (tool, context: AppActionContext, ports) => {
      const companyId = await ownCompany(ports, context.actor);
      if (companyId === null) return null;
      const { asOf } = statedFigurePeriod(tool.period);
      if (tool.period !== null && asOf === null) {
        return refusal("Which month are those figures for?");
      }
      const claimKey = STATED_FIGURE_METRICS[tool.metric].claimKey;
      const groups = await figureContradictionGroups(
        evidence(ports),
        context.actor,
        companyId,
      ).catch(() => null);
      const group = groups?.find(
        (found) => found.claimKey === claimKey && found.asOf === asOf,
      );
      if (group === undefined) {
        return refusal(
          "I couldn't find two different values for that figure and date on your company's record, so there is nothing to settle.",
        );
      }
      const claimIds = group.claims.map(({ claim }) => claim.id);
      if (tool.keepAmount === null) {
        return { companyId, claimIds, keep: null };
      }
      const amount = tool.keepAmount;
      const kept = group.claims.find(({ value }) =>
        value.kind === "MONEY"
          ? Number(value.amount) === amount
          : value.value === amount,
      );
      if (kept === undefined) {
        return refusal(
          `That value isn't one of the recorded ones: ${[
            ...new Set(
              group.claims.map(({ value }) => statedFigureAmountWords(value)),
            ),
          ].join(" or ")}. Which is right?`,
        );
      }
      return { companyId, claimIds, keep: kept.claim.id };
    },
  },
});

/**
 * A repeated settlement of readings no longer in disagreement (the kept
 * value CURRENT, the others SUPERSEDED) is theirs to repeat: the run
 * answers ALREADY_SETTLED. Anything else not open is refused.
 */
async function settledBefore(
  ports: AppActionPorts,
  actor: ActorContext,
  input: SettleInput,
): Promise<boolean> {
  const port = ports.figureContradictions;
  if (port === undefined || input.keep === null) return false;
  if (
    ports.ownCompanyId !== undefined &&
    (await ownCompany(ports, actor)) !== input.companyId
  ) {
    return false;
  }
  return figureContradictionSettled(port, {
    actor,
    companyId: input.companyId,
    claimIds: input.claimIds,
    keep: input.keep,
  }).catch(() => false);
}

export const FIGURE_CONTRADICTION_ACTIONS = [SETTLE_FIGURE_CONTRADICTION];
