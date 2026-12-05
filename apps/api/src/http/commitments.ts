import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import {
  CapitalObjectiveNotFoundError,
  availableRoundSteps,
  isRoundNotFound,
  ownershipEstimate,
  roundNotices,
  type CapitalRoundService,
  type CapitalService,
} from "@capital-q/capital";
import { CompanyIdSchema } from "@capital-q/companies";
import {
  CapitalLedgerDtoSchema,
  CapitalRoundHistoryDtoSchema,
  COMPANY_CAPITAL_LEDGER_PATH,
  COMPANY_CAPITAL_ROUND_HISTORY_PATH,
  COMPANY_FUNDRAISING_EXPORT_FILE_NAME,
  COMPANY_FUNDRAISING_EXPORT_PATH,
  CSV_CONTENT_TYPE,
  MyCommitmentsDtoSchema,
  MyCommitmentsQuerySchema,
  NETWORK_INVESTOR_RELATIONSHIPS_PATH,
  NETWORK_MY_COMMITMENTS_PATH,
  RelationshipListDtoSchema,
  createProblemDetails,
  FundraisingDtoSchema,
  IDEMPOTENCY_KEY_HEADER,
  IdempotencyKeyHeaderSchema,
  NETWORK_COMMITMENT_ADOPT_PATH,
  NETWORK_COMMITMENT_CONFIRM_PATH,
  NETWORK_COMMITMENT_DISPUTE_PATH,
  NETWORK_COMMITMENT_WITHDRAW_PATH,
  NETWORK_COMPANY_FUNDRAISING_PATH,
  NETWORK_RELATIONSHIP_COMMITMENTS_PATH,
  parseContract,
  PROBLEM_CONTENT_TYPE,
  RelationshipCommitmentsDtoSchema,
  StateCommitmentRequestSchema,
  UuidSchema,
} from "@capital-q/contracts";
import {
  fundraisingExportRows,
  type CommitmentLedger,
  type CommitmentOutcome,
  type CommitmentService,
} from "@capital-q/network";
import { investedWithoutCommitment } from "@capital-q/network/steps";
import { reportCsvRows } from "@capital-q/results";

import { ownReader } from "./own-reads.js";
import {
  getActorContext,
  requireActorContextHook,
  type ActorContextDependencies,
} from "../security/actor-context.js";

/**
 * Commitments and the raise (Product Specification 6.6.14-6.6.15).
 *
 * Ids are input; Network decides whether the caller is a party and for
 * which side, so a relationship or commitment that is not theirs is the same
 * 404 as one that does not exist. Stating money is a consequential POST
 * and carries an Idempotency-Key; only the other side can confirm.
 */

export type CommitmentRoutesDependencies = ActorContextDependencies & {
  readonly commitments: CommitmentService;
  /** The company's active raise, for the target and what remains. */
  readonly capital?:
    Pick<CapitalService, "getCurrentCapitalObjective"> | undefined;
  /** The company's rounds (2026-10-04), for the Capital page's book. */
  readonly capitalRounds?:
    | Pick<
        CapitalRoundService,
        "listRounds" | "roundHistory" | "roundsForInvestorCommitments"
      >
    | undefined;
  /** Today (UTC, YYYY-MM-DD) for date notices; injectable for tests. */
  readonly today?: (() => string) | undefined;
};

type Sums = { raised: string; confirmed: string; pledged: string };
const ZERO: Sums = { raised: "0", confirmed: "0", pledged: "0" };

/**
 * Per-currency totals over the ledger's per-round sums. Exact: integer
 * minor units (amounts carry at most two decimals), never floats.
 */
export function totalsOf(
  sums: CommitmentLedger["sums"],
): (Sums & { currencyCode: string })[] {
  const minor = (value: string) => {
    const [whole = "0", fraction = ""] = value.split(".");
    return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0").slice(0, 2));
  };
  const text = (value: bigint) =>
    value % 100n === 0n
      ? (value / 100n).toString()
      : `${(value / 100n).toString()}.${(value % 100n).toString().padStart(2, "0")}`;
  const by = new Map<string, [bigint, bigint, bigint]>();
  for (const sum of sums) {
    const at = by.get(sum.currencyCode) ?? [0n, 0n, 0n];
    by.set(sum.currencyCode, [
      at[0] + minor(sum.received),
      at[1] + minor(sum.confirmed),
      at[2] + minor(sum.pledged),
    ]);
  }
  return [...by.entries()].map(
    ([currencyCode, [raised, confirmed, pledged]]) => ({
      currencyCode,
      raised: text(raised),
      confirmed: text(confirmed),
      pledged: text(pledged),
    }),
  );
}

function paramOf(request: FastifyRequest, name: string): string | null {
  const params = request.params as Readonly<Record<string, unknown>>;
  const parsed = UuidSchema.safeParse(params[name]);
  return parsed.success ? parsed.data : null;
}

const REFUSED = {
  NOT_FOUND: { status: 404, code: "RESOURCE_NOT_FOUND", detail: "Not found." },
  NOT_CONNECTED: {
    status: 409,
    code: "RESOURCE_CONFLICT",
    detail: "Commitments open once you're connected.",
  },
  NOT_ALLOWED: {
    status: 409,
    code: "RESOURCE_CONFLICT",
    detail: "Only the other side can confirm this, and only while it stands.",
  },
} as const;

function answer<T>(
  request: FastifyRequest,
  reply: FastifyReply,
  outcome: CommitmentOutcome<T>,
) {
  if (outcome.outcome === "REFUSED") {
    const refusal = REFUSED[outcome.code];
    const problem = createProblemDetails({
      code: refusal.code,
      requestId: request.id,
      detail: refusal.detail,
    });
    return reply
      .status(problem.status)
      .type(PROBLEM_CONTENT_TYPE)
      .header("Cache-Control", "no-store")
      .send(problem);
  }
  void reply.header("Cache-Control", "no-store");
  return RelationshipCommitmentsDtoSchema.parse(outcome.value);
}

export function registerCommitmentRoutes(
  app: FastifyInstance,
  dependencies: CommitmentRoutesDependencies,
): void {
  const withContext = requireActorContextHook(dependencies);
  const { commitments, capital } = dependencies;

  app.get(
    NETWORK_RELATIONSHIP_COMMITMENTS_PATH,
    { onRequest: withContext },
    async (request, reply) => {
      const relationshipId = paramOf(request, "relationshipId");
      if (relationshipId === null) return reply.callNotFound();
      const found = await commitments.view(
        getActorContext(request),
        relationshipId,
      );
      return answer(
        request,
        reply,
        found === null
          ? { outcome: "REFUSED", code: "NOT_FOUND" }
          : { outcome: "OK", value: found },
      );
    },
  );

  app.post(
    NETWORK_RELATIONSHIP_COMMITMENTS_PATH,
    { onRequest: withContext },
    async (request, reply) => {
      const relationshipId = paramOf(request, "relationshipId");
      if (relationshipId === null) return reply.callNotFound();
      const rawKey = request.headers[IDEMPOTENCY_KEY_HEADER];
      const idempotencyKey = parseContract(
        IdempotencyKeyHeaderSchema,
        typeof rawKey === "string" ? rawKey : undefined,
        "An Idempotency-Key header is required to record a commitment.",
      );
      const body = parseContract(
        StateCommitmentRequestSchema,
        request.body,
        "The commitment is not valid.",
      );
      return answer(
        request,
        reply,
        await commitments.state({
          actor: getActorContext(request),
          relationshipId: relationshipId,
          request: body,
          idempotencyKey,
        }),
      );
    },
  );

  app.post(
    NETWORK_COMMITMENT_CONFIRM_PATH,
    { onRequest: withContext },
    async (request, reply) => {
      const commitmentId = paramOf(request, "commitmentId");
      if (commitmentId === null) return reply.callNotFound();
      return answer(
        request,
        reply,
        await commitments.confirm(getActorContext(request), commitmentId),
      );
    },
  );

  app.post(
    NETWORK_COMMITMENT_WITHDRAW_PATH,
    { onRequest: withContext },
    async (request, reply) => {
      const commitmentId = paramOf(request, "commitmentId");
      if (commitmentId === null) return reply.callNotFound();
      return answer(
        request,
        reply,
        await commitments.withdraw(getActorContext(request), commitmentId),
      );
    },
  );

  // Money Q heard in a call: a party adopts it as their side's statement
  // (the other side then confirms) or disputes it. Never deleted.
  app.post(
    NETWORK_COMMITMENT_ADOPT_PATH,
    { onRequest: withContext },
    async (request, reply) => {
      const commitmentId = paramOf(request, "commitmentId");
      if (commitmentId === null) return reply.callNotFound();
      const rawKey = request.headers[IDEMPOTENCY_KEY_HEADER];
      const idempotencyKey = parseContract(
        IdempotencyKeyHeaderSchema,
        typeof rawKey === "string" ? rawKey : undefined,
        "An Idempotency-Key header is required to adopt a commitment.",
      );
      return answer(
        request,
        reply,
        await commitments.adopt(
          getActorContext(request),
          commitmentId,
          idempotencyKey,
        ),
      );
    },
  );

  app.post(
    NETWORK_COMMITMENT_DISPUTE_PATH,
    { onRequest: withContext },
    async (request, reply) => {
      const commitmentId = paramOf(request, "commitmentId");
      if (commitmentId === null) return reply.callNotFound();
      return answer(
        request,
        reply,
        await commitments.dispute(getActorContext(request), commitmentId),
      );
    },
  );

  // The Capital page's book (2026-10-04): the company's rounds with what
  // each raised (RECEIVED money only), the all-time totals, every live
  // commitment with this side's next step. Rounds are the raise's own
  // capability; the book is the company's own relationship listing.
  app.get(
    COMPANY_CAPITAL_LEDGER_PATH,
    { onRequest: withContext },
    async (request, reply) => {
      const rawCompanyId = paramOf(request, "companyId");
      if (rawCompanyId === null || dependencies.capitalRounds === undefined) {
        return reply.callNotFound();
      }
      const actor = getActorContext(request);
      const companyId = CompanyIdSchema.parse(rawCompanyId);
      let rounds: Awaited<ReturnType<CapitalRoundService["listRounds"]>>;
      try {
        rounds = await dependencies.capitalRounds.listRounds({
          actor,
          companyId,
        });
      } catch (error: unknown) {
        if (isRoundNotFound(error)) return reply.callNotFound();
        throw error;
      }
      const ledger = await commitments.ledger({
        actor,
        side: "COMPANY",
        companyId,
      });
      void reply.header("Cache-Control", "no-store");
      const today = (
        dependencies.today ?? (() => new Date().toISOString().slice(0, 10))
      )();
      return CapitalLedgerDtoSchema.parse({
        rounds: rounds.map((round) => {
          const sum = ledger.sums.find(
            (item) =>
              item.roundId === round.id &&
              item.currencyCode === round.target.currency,
          );
          const sums =
            sum === undefined
              ? ZERO
              : {
                  raised: sum.received,
                  confirmed: sum.confirmed,
                  pledged: sum.pledged,
                };
          // Money in this round in another currency: shown apart, never
          // converted, never in the meter.
          const otherCurrencies = ledger.sums
            .filter(
              (item) =>
                item.roundId === round.id &&
                item.currencyCode !== round.target.currency,
            )
            .map((item) => ({
              currencyCode: item.currencyCode,
              raised: item.received,
              confirmed: item.confirmed,
              pledged: item.pledged,
            }));
          return {
            ...round,
            sums,
            otherCurrencies,
            steps: availableRoundSteps(round.status),
            notices: roundNotices({
              round: {
                id: round.id,
                status: round.status,
                target: round.target.amount,
                hardCap: round.terms.hardCap,
                targetCloseOn: round.terms.targetCloseOn,
                reportedRaised: round.terms.reportedRaised,
              },
              sums,
              otherCurrencyCount: otherCurrencies.length,
              otherRounds: rounds,
              today,
            }),
          };
        }),
        currentRoundId: rounds.find((round) => round.isCurrent)?.id ?? null,
        totals: totalsOf(ledger.sums),
        commitments: ledger.commitments,
      });
    },
  );

  // A round's history (P8): every change with its previous values.
  app.get(
    COMPANY_CAPITAL_ROUND_HISTORY_PATH,
    { onRequest: withContext },
    async (request, reply) => {
      const rawCompanyId = paramOf(request, "companyId");
      const roundId = paramOf(request, "roundId");
      if (
        rawCompanyId === null ||
        roundId === null ||
        dependencies.capitalRounds === undefined
      ) {
        return reply.callNotFound();
      }
      try {
        const events = await dependencies.capitalRounds.roundHistory({
          actor: getActorContext(request),
          companyId: CompanyIdSchema.parse(rawCompanyId),
          roundId,
        });
        void reply.header("Cache-Control", "no-store");
        return CapitalRoundHistoryDtoSchema.parse({ events });
      } catch (error: unknown) {
        if (isRoundNotFound(error)) return reply.callNotFound();
        throw error;
      }
    },
  );

  // An investor's own commitments across companies, and what they invested.
  // P8: each commitment both sides agreed carries its round's summary --
  // terms they agreed to and an ownership ESTIMATE -- read only for round
  // ids Network returned as this investor's own (never target or totals).
  app.get(
    NETWORK_MY_COMMITMENTS_PATH,
    { onRequest: withContext },
    async (request, reply) => {
      const query = parseContract(
        MyCommitmentsQuerySchema,
        request.query ?? {},
        "The query is not valid.",
      );
      const ledger = await commitments.ledger({
        actor: getActorContext(request),
        side: "INVESTOR",
      });
      const agreed = new Set(
        ledger.commitments
          .filter(
            (item) =>
              item.roundId !== null &&
              (item.status === "CONFIRMED" ||
                item.status === "TRANSFER_SENT" ||
                item.status === "RECEIVED"),
          )
          .map((item) => item.id),
      );
      const roundIds = ledger.commitments.flatMap((item) =>
        agreed.has(item.id) && item.roundId !== null ? [item.roundId] : [],
      );
      const rounds =
        dependencies.capitalRounds === undefined || roundIds.length === 0
          ? null
          : await dependencies.capitalRounds.roundsForInvestorCommitments(
              roundIds,
            );
      // Item 14: the book's invested companies with no commitment at all,
      // over their own relationship list read as them (null: unread).
      const unrecorded =
        query.include === "unrecorded"
          ? {
              unrecorded: await ownReader(app, request)(
                NETWORK_INVESTOR_RELATIONSHIPS_PATH,
                RelationshipListDtoSchema,
              ).then(
                (list) =>
                  investedWithoutCommitment(list.items, ledger.commitments),
                () => null,
              ),
            }
          : {};
      void reply.header("Cache-Control", "no-store");
      return MyCommitmentsDtoSchema.parse({
        ...unrecorded,
        totals: totalsOf(ledger.sums),
        commitments: ledger.commitments.map((item) => {
          const found =
            rounds !== null && agreed.has(item.id) && item.roundId !== null
              ? rounds.get(item.roundId)
              : undefined;
          if (found === undefined) return item;
          const { currency, ...view } = found;
          return {
            ...item,
            round: {
              ...view,
              ownershipEstimate: ownershipEstimate({
                amount: item.amount,
                currency: item.currencyCode,
                roundCurrency: currency,
                instrument: view.instrument,
                terms: view,
              }),
            },
          };
        }),
      });
    },
  );

  app.get(
    NETWORK_COMPANY_FUNDRAISING_PATH,
    { onRequest: withContext },
    async (request, reply) => {
      const rawCompanyId = paramOf(request, "companyId");
      if (rawCompanyId === null) return reply.callNotFound();
      const actor = getActorContext(request);
      const companyId = CompanyIdSchema.parse(rawCompanyId);
      let target: { amount: string; currencyCode: string } | null = null;
      if (capital !== undefined) {
        try {
          const objective = await capital.getCurrentCapitalObjective({
            actor,
            companyId,
          });
          target = {
            amount: objective.target.amount,
            currencyCode: objective.target.currency,
          };
        } catch (error: unknown) {
          // No active raise: the view still shows what is committed.
          if (!(error instanceof CapitalObjectiveNotFoundError)) throw error;
        }
      }
      const view = await commitments.fundraising({
        actor,
        companyId,
        target,
      });
      void reply.header("Cache-Control", "no-store");
      return FundraisingDtoSchema.parse(view);
    },
  );

  // The raise as a CSV (mobile, 4 Dec 2026; was the web's capital/export):
  // the same fundraising view, so Network's own check decides: a company
  // that is not the caller's is the same 404 as one that does not exist.
  // The target only shapes totals, which the file does not carry.
  app.get(
    COMPANY_FUNDRAISING_EXPORT_PATH,
    { onRequest: withContext },
    async (request, reply) => {
      const companyId = paramOf(request, "companyId");
      if (companyId === null) return reply.callNotFound();
      const view = await commitments.fundraising({
        actor: getActorContext(request),
        companyId: CompanyIdSchema.parse(companyId),
        target: null,
      });
      return reply
        .header("Cache-Control", "no-store")
        .header("Content-Type", CSV_CONTENT_TYPE)
        .header(
          "Content-Disposition",
          `attachment; filename="${COMPANY_FUNDRAISING_EXPORT_FILE_NAME}"`,
        )
        .header("X-Content-Type-Options", "nosniff")
        .send(reportCsvRows(fundraisingExportRows(view)));
    },
  );
}
