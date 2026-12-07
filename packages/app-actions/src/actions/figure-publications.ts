import { z } from "zod";

import {
  COMPANY_FIGURE_PUBLISH_PATH,
  COMPANY_FIGURE_WITHDRAW_PATH,
  FigureAudienceDtoSchema,
  FigurePublicationResponseSchema,
  FigureValueDtoSchema,
  type FigureAudienceDto,
  type FigurePublicationResponse,
} from "@capital-q/contracts";
import {
  claimDate,
  figureLabelOf,
  figurePublicationRefusal,
  figureSeriesKey,
  figureValueOf,
  listOwnFigures,
  ownFigureOf,
  publishFigure,
  STATED_FIGURE_METRIC_CODES,
  STATED_FIGURE_METRICS,
  statedFigureAmountWords,
  statedFigureDateWords,
  statedFigurePeriod,
  withdrawFigurePublication,
  type FigurePublicationOutcome,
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
 * A8 founder publish route (owner decision 116, ADR 0083): a founder shows
 * one of their own company's figures to investors, labelled company-stated
 * and never scored, or withdraws it. One declaration each: the screen's
 * route and Q's tool, which only prepares a card. Showing a figure is a
 * disclosure: confirmed by the card's button, never by a spoken yes (as
 * sharing the raise). The approval binds to the exact figure
 * {claimId, revisionId, value, asOf} and audience: if the figure changed
 * since, nothing is written.
 */

const evidence = (ports: AppActionPorts) =>
  ports.figurePublications ?? portMissing("figurePublications");

const PublishInput = z
  .object({
    companyId: z.string().uuid(),
    claimId: z.string().uuid(),
    revisionId: z.string().uuid(),
    value: FigureValueDtoSchema,
    asOf: z.iso.date().nullable(),
    audience: FigureAudienceDtoSchema,
    /** Q's card names the investor; the screen's route never sets it. */
    recipientName: z.string().max(200).optional(),
  })
  .strict();
type PublishInput = z.infer<typeof PublishInput>;

const WithdrawInput = z
  .object({ companyId: z.string().uuid(), claimId: z.string().uuid() })
  .strict();
type WithdrawInput = z.infer<typeof WithdrawInput>;

const PERIOD = /^(\d{4})-(0[1-9]|1[0-2])(?:-(0[1-9]|[12]\d|3[01]))?$/u;

const FigureTool = {
  metric: z
    .enum(STATED_FIGURE_METRIC_CODES)
    .describe(
      "Which of their company's figures: MRR, ARR, REVENUE, BURN, CASH, RUNWAY, GROSS_MARGIN, CUSTOMERS, USERS or CHURN.",
    ),
  period: z
    .string()
    .regex(PERIOD)
    .nullable()
    .describe(
      "The month (YYYY-MM) or day (YYYY-MM-DD) the figure is for, null when it has no date.",
    ),
};

const PublishTool = z
  .object({
    ...FigureTool,
    investor: z
      .string()
      .max(200)
      .nullable()
      .describe(
        "One investor they have a relationship with, as they named them; null to show it to every investor on Capital Q who can see their company.",
      ),
  })
  .strict();
type PublishToolInput = z.infer<typeof PublishTool>;

const WithdrawTool = z.object(FigureTool).strict();
type WithdrawToolInput = z.infer<typeof WithdrawTool>;

async function ownCompany(
  ports: AppActionPorts,
  actor: ActorContext,
): Promise<string | null> {
  return ports.ownCompanyId === undefined
    ? null
    : await ports.ownCompanyId(actor).catch(() => null);
}

/** Their company, when the composition knows it, must be the input's. */
async function theirCompany(
  ports: AppActionPorts,
  actor: ActorContext,
  companyId: string,
): Promise<boolean> {
  return (
    ports.ownCompanyId === undefined ||
    (await ownCompany(ports, actor)) === companyId
  );
}

/** One of their relationships, named as the visibility page names it. */
async function relationshipOf(
  ports: AppActionPorts,
  actor: ActorContext,
  companyId: string,
  relationshipId: string,
) {
  if (ports.visibility === undefined) return null;
  const state = await ports.visibility
    .state({ actor, companyId })
    .catch(() => null);
  return (
    state?.relationships.find(
      (candidate) => candidate.relationshipId === relationshipId,
    ) ?? null
  );
}

/** Why the publication cannot be offered, or null (route and card alike). */
async function publishRefusal(
  ports: AppActionPorts,
  actor: ActorContext,
  input: PublishInput,
): Promise<string | null> {
  const port = ports.figurePublications;
  const notTheirs = "That figure isn't on your company's record.";
  if (port === undefined) return notTheirs;
  if (!(await theirCompany(ports, actor, input.companyId))) return notTheirs;
  const claim = await ownFigureOf(port, actor, input.companyId, input.claimId);
  if (claim === null) return notTheirs;
  if (
    input.audience.scope === "relationship_shared" &&
    (await relationshipOf(
      ports,
      actor,
      input.companyId,
      input.audience.relationshipId,
    )) === null
  ) {
    return "You can share a figure with an investor you have a relationship with.";
  }
  return null;
}

/** "USD 120,000 as your MRR for October 2026" from the approved binding. */
async function figureWords(
  ports: AppActionPorts,
  actor: ActorContext,
  input: { readonly companyId: string; readonly claimId: string },
): Promise<string | null> {
  const port = ports.figurePublications;
  if (port === undefined) return null;
  const claim = await ownFigureOf(port, actor, input.companyId, input.claimId);
  if (claim === null) return null;
  const value = figureValueOf(claim);
  if (value === null) return null;
  const date = statedFigureDateWords(claimDate(claim));
  const label = figureLabelOf(figureSeriesKey(claim.claimKey));
  return `${statedFigureAmountWords(value)} as your ${label}${date === "undated" ? "" : ` ${date}`}`;
}

const respond = (out: FigurePublicationOutcome): FigurePublicationResponse =>
  FigurePublicationResponseSchema.parse({
    outcome: out.outcome,
    claimId: out.claimId,
  });

const problem = (out: FigurePublicationOutcome) =>
  out.outcome === "CHANGED"
    ? {
        code: "VERSION_CONFLICT" as const,
        detail:
          "That figure changed since you looked, so nothing was shared. Look at it again.",
      }
    : out.outcome === "REFUSED"
      ? {
          code: "RESOURCE_CONFLICT" as const,
          detail: out.reason ?? "That figure can't be shared now.",
        }
      : null;

/** The figure the tool names: one of theirs, for that metric and date. */
async function namedFigure(
  ports: AppActionPorts,
  context: AppActionContext,
  tool: { readonly metric: PublishToolInput["metric"]; readonly period: string | null },
  published: boolean,
) {
  const companyId = await ownCompany(ports, context.actor);
  if (companyId === null) return null;
  const { asOf } = statedFigurePeriod(tool.period);
  if (tool.period !== null && asOf === null) {
    return refusal("Which month is that figure for?");
  }
  const series = figureSeriesKey(STATED_FIGURE_METRICS[tool.metric].claimKey);
  const figures = await listOwnFigures(
    evidence(ports),
    context.actor,
    companyId,
  ).catch(() => null);
  const found = (figures ?? []).filter(
    (figure) =>
      figure.claimKey === series &&
      figure.asOf === asOf &&
      (figure.publishedTo !== null) === published,
  );
  if (found.length === 0) {
    return refusal(
      published
        ? "That figure isn't shown to investors, so there is nothing to withdraw."
        : "I couldn't find that figure on your company's record. Tell me the figure first, or keep it from your deck.",
    );
  }
  const [figure, ...others] = found;
  if (figure === undefined || others.length > 0) {
    return refusal(
      "That figure has more than one value recorded for that date. Settle which is right first.",
    );
  }
  return { companyId, figure };
}

export const PUBLISH_COMPANY_FIGURE = defineAppAction<
  PublishInput,
  FigurePublicationOutcome,
  PublishToolInput
>({
  name: "company.figure.publish",
  short: "share a figure with investors",
  area: "records",
  classification: "CONSEQUENTIAL",
  // A disclosure: never by words, never by Q alone (ADR 0043, 0083).
  consequence: "DISCLOSURE",
  supersedes: true,
  supersedeKey: (input) => input.claimId,
  does: "Shows one of their own company's figures to investors on Capital Q, or to one investor they have a relationship with, labelled as company-stated and never scored. A figure with a conflicting value, or one that would show two of cash, burn and runway together, is refused.",
  input: PublishInput,
  output: z.custom<FigurePublicationOutcome>(),
  authorize: async (ports, context, input) => {
    const reason = await publishRefusal(ports, context.actor, input);
    return reason === null ? { ok: true } : { ok: false, reason };
  },
  run: (ports, context, input) =>
    publishFigure(evidence(ports), {
      actor: context.actor,
      companyId: input.companyId,
      binding: {
        claimId: input.claimId,
        revisionId: input.revisionId,
        value: input.value,
        asOf: input.asOf,
      },
      audience: input.audience,
      correlationId: context.correlationId,
      idempotencyKey: context.idempotencyKey,
    }),
  targets: (input) => [{ kind: "COMPANY", companyId: input.companyId }],
  counterpartOf: (ports, actor, input) =>
    figureWords(ports, actor, input).catch(() => null),
  card: (input, names) => {
    const what = names?.counterpart ?? "this figure";
    return input.audience.scope === "network_visible"
      ? {
          summary: `Show ${what} to investors on Capital Q`,
          preview:
            "Investors who can see your company will see this figure, labelled as stated by your company. It is never used to score or rank your company. You can withdraw it at any time; what they already saw can't be recalled.",
        }
      : {
          summary: `Share ${what} with ${input.recipientName ?? "this investor"}`,
          preview:
            "Only this investor will see this figure, labelled as stated by your company. It is never used to score or rank your company. You can withdraw it at any time; what they already saw can't be recalled.",
        };
  },
  done: (out, input) =>
    out.outcome === "CHANGED"
      ? "That figure changed since you looked, so nothing was shared. Look at it again."
      : out.outcome === "REFUSED"
        ? (out.reason ?? "That figure can't be shared now.")
        : out.outcome === "ALREADY_PUBLISHED"
          ? "They can already see that figure; nothing changed."
          : input.audience.scope === "network_visible"
            ? "Done. Investors who can see your company now see that figure, labelled as stated by your company."
            : `Done. ${input.recipientName ?? "They"} can now see that figure, labelled as stated by your company.`,
  succeeded: (out) => out.outcome === "PUBLISHED" || out.outcome === "ALREADY_PUBLISHED",
  http: {
    method: "POST",
    path: COMPANY_FIGURE_PUBLISH_PATH,
    fromRequest: (params, body) => ({
      ...(typeof body === "object" && body !== null ? body : {}),
      companyId: params["companyId"],
    }),
    problem,
    respond,
  },
  tool: {
    name: "propose_publish_company_figure",
    description:
      "For a founder, about their own company: when they ask to show one of their recorded figures to investors (all investors on Capital Q who can see the company, or one investor they have a relationship with), prepare it for their approval. It is shown labelled as stated by the company and never scored. Never to record a new figure (use propose_company_figure). Nothing is shown until they press Approve on exactly this card.",
    input: PublishTool,
    references: { investor: "RELATIONSHIP" },
    scopes: ["COMPANY_PROFILE"],
    purposes: ["OWN_COMPANY_QUESTION", "ACTION_PREPARATION"],
    eval: {
      say: [
        "Show our October MRR to investors.",
        "Share our ARR with {name}.",
      ],
      names: "RELATIONSHIP",
      orSays: "couldn't find that figure|settle which is right|cash, burn|isn't on your company",
    },
    toCanonical: async (tool, context, ports) => {
      const named = await namedFigure(ports, context, tool, false);
      if (named === null || "refused" in named) return named;
      const { companyId, figure } = named;
      let audience: FigureAudienceDto = { scope: "network_visible" };
      let recipientName: string | undefined;
      if (tool.investor !== null) {
        const relationship = await relationshipOf(
          ports,
          context.actor,
          companyId,
          tool.investor,
        );
        if (relationship === null) return null;
        audience = {
          scope: "relationship_shared",
          relationshipId: relationship.relationshipId,
        };
        recipientName = relationship.name;
      }
      return {
        companyId,
        claimId: figure.claimId,
        revisionId: figure.revisionId,
        value: figure.value,
        asOf: figure.asOf,
        audience,
        ...(recipientName === undefined ? {} : { recipientName }),
      };
    },
    // What the screen would refuse, said before anyone is asked.
    refuse: async (input, ports, context) => {
      const port = ports.figurePublications;
      if (port === undefined) return null;
      const claim = await ownFigureOf(
        port,
        context.actor,
        input.companyId,
        input.claimId,
      );
      if (claim === null) return null;
      const claims = await port
        .listClaims({
          actor: context.actor,
          subject: { subjectType: "COMPANY", subjectId: input.companyId },
        })
        .catch(() => null);
      return claims === null
        ? null
        : figurePublicationRefusal(claims, claim, input.audience);
    },
  },
});

export const WITHDRAW_COMPANY_FIGURE = defineAppAction<
  WithdrawInput,
  FigurePublicationOutcome,
  WithdrawToolInput
>({
  name: "company.figure.withdraw",
  short: "stop sharing a figure",
  area: "records",
  classification: "CONSEQUENTIAL",
  does: "Stops showing one of their own company's figures to investors: private to the company again, as a new revision. What investors already saw can't be recalled.",
  input: WithdrawInput,
  output: z.custom<FigurePublicationOutcome>(),
  authorize: async (ports, context, input) => {
    const port = ports.figurePublications;
    const theirs =
      port !== undefined &&
      (await theirCompany(ports, context.actor, input.companyId)) &&
      (await ownFigureOf(
        port,
        context.actor,
        input.companyId,
        input.claimId,
      )) !== null;
    return theirs
      ? { ok: true }
      : { ok: false, reason: "That figure isn't on your company's record." };
  },
  run: (ports, context, input) =>
    withdrawFigurePublication(evidence(ports), {
      actor: context.actor,
      companyId: input.companyId,
      claimId: input.claimId,
      correlationId: context.correlationId,
      idempotencyKey: context.idempotencyKey,
    }),
  targets: (input) => [{ kind: "COMPANY", companyId: input.companyId }],
  counterpartOf: (ports, actor, input) =>
    figureWords(ports, actor, input).catch(() => null),
  card: (_input, names) => ({
    summary: `Stop showing ${names?.counterpart ?? "this figure"} to investors`,
    preview:
      "The figure becomes private to your company again. It stays on your record and in its history. What investors already saw can't be recalled.",
  }),
  done: (out) =>
    out.outcome === "CHANGED"
      ? "That figure changed since you looked, so nothing was withdrawn. Look at it again."
      : out.outcome === "ALREADY_WITHDRAWN"
        ? "That figure was already private to your company; nothing changed."
        : "Done. That figure is private to your company again.",
  succeeded: (out) => out.outcome !== "CHANGED",
  http: {
    method: "POST",
    path: COMPANY_FIGURE_WITHDRAW_PATH,
    fromRequest: (params, body) => ({
      ...(typeof body === "object" && body !== null ? body : {}),
      companyId: params["companyId"],
    }),
    problem,
    respond,
  },
  tool: {
    name: "propose_withdraw_company_figure_publication",
    description:
      "For a founder, about their own company: when they ask to stop showing one of their figures to investors, prepare it for their approval. It becomes private to the company again; nothing is deleted. Never to withdraw the figure itself from the record (use propose_withdraw_company_claim).",
    input: WithdrawTool,
    references: {},
    scopes: ["COMPANY_PROFILE"],
    purposes: ["OWN_COMPANY_QUESTION", "ACTION_PREPARATION"],
    eval: {
      say: [
        "Stop showing our October MRR to investors.",
        "Make our ARR private again.",
      ],
      orSays: "nothing to withdraw|settle which is right",
    },
    toCanonical: async (tool, context, ports) => {
      const named = await namedFigure(ports, context, tool, true);
      if (named === null || "refused" in named) return named;
      return { companyId: named.companyId, claimId: named.figure.claimId };
    },
  },
});

export const FIGURE_PUBLICATION_ACTIONS = [
  PUBLISH_COMPANY_FIGURE,
  WITHDRAW_COMPANY_FIGURE,
];
