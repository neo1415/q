import Fastify, { type FastifyReply } from "fastify";
import { describe, expect, it } from "vitest";

import {
  createProblemDetails,
  isRankedPipelineSort,
  notAssessedUnicornPotential,
  NETWORK_INVESTOR_PIPELINE_PATH,
  PROBLEM_CONTENT_TYPE,
  RelationshipPipelineDtoSchema,
  RelationshipPipelineRankedQuerySchema,
  type CompanyScoresDto,
} from "@capital-q/contracts";
import { selectRelationshipPipeline } from "@capital-q/network";
import { createLogger } from "@capital-q/observability";

import { replyOwnRefusal } from "../src/http/own-reads.js";
import { readRankedPipeline } from "../src/http/pipeline-ranked.js";
import { registerProblemHandling } from "../src/http/problem-handler.js";
import {
  createQFitScores,
  type QFitScores,
} from "../src/q/fit-scores-client.js";

/**
 * The investor pipeline's ranked orders (mobile page loaders, 5 Dec 2026;
 * were the web page's). The plain route is stood in for by the Network
 * context's own page selection over a fixed list, and answers only the
 * caller's own token, as the real one answers only the caller's own
 * organisation. The Q API is a fetch double that sees what the ranked read
 * sends it.
 */

const AT = (minutesBefore: number) =>
  new Date(Date.UTC(2026, 9, 6, 18) - minutesBefore * 60_000).toISOString();
const companyId = (n: number) =>
  `a0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const row = (n: number) => ({
  relationshipId: `88888888-0000-4000-8000-${String(n).padStart(12, "0")}`,
  counterpart: {
    kind: "COMPANY" as const,
    id: companyId(n),
    name: `Co ${String(n)}`,
  },
  state: "CONNECTED" as const,
  // Newer first in the plain order: row 1 is the newest.
  stateSince: AT(n),
  nextStep: "SCHEDULE_MEETING" as const,
});

const investability: CompanyScoresDto["investability"] = {
  status: "NOT_ASSESSED",
  score: null,
  band: null,
  confidence: null,
  cappedByConfidence: false,
  coverage: {
    areasScored: 0,
    areasTotal: 8,
    criteriaScored: 0,
    criteriaApplicable: 20,
  },
  stage: null,
  up: [],
  down: [],
  missing: [],
  methodVersion: "investiq/v1",
  assessedAt: null,
};

const scored = (
  n: number,
  suitability: number | null,
  unicorn?: number | null,
): CompanyScoresDto => ({
  companyId: companyId(n),
  investability,
  suitability:
    suitability === null
      ? null
      : {
          status: "SCORED",
          score: suitability,
          band: "GOOD_FIT",
          confidence: "MEDIUM",
          coverage: { known: 3, applicable: 5 },
          up: [],
          down: [],
          missing: [],
          configVersion: "fit/v1",
        },
  ...(unicorn === undefined
    ? {}
    : {
        unicornPotential: {
          ...notAssessedUnicornPotential("unicorn-potential.v1"),
          ...(unicorn === null
            ? { status: "INSUFFICIENT_EVIDENCE" as const }
            : { status: "SCORED" as const, overallScore: unicorn }),
        },
      }),
});

function server(
  rows: readonly ReturnType<typeof row>[],
  scores: readonly CompanyScoresDto[],
) {
  const app = Fastify();
  registerProblemHandling(
    app,
    createLogger(
      { serviceName: "api-test", environment: "test" },
      { level: "silent" },
    ),
  );
  const seen: string[] = [];
  const asked: {
    ids: readonly string[];
    headers: Record<string, string>;
  }[] = [];
  // The Q API, as the ranked read asks it: only the caller's headers.
  const fitScores: QFitScores = (headers, ids) => {
    asked.push({ ids: [...ids], headers: { ...headers } });
    const wanted = new Set(ids);
    return Promise.resolve(scores.filter((dto) => wanted.has(dto.companyId)));
  };
  app.get(NETWORK_INVESTOR_PIPELINE_PATH, async (request, reply) => {
    if (request.headers["authorization"] !== "Bearer own-token") {
      return notFound(reply, request.id);
    }
    const query = RelationshipPipelineRankedQuerySchema.parse(request.query);
    if (isRankedPipelineSort(query.sort)) {
      try {
        return RelationshipPipelineDtoSchema.parse(
          await readRankedPipeline(
            app,
            request,
            { ...query, sort: query.sort },
            fitScores,
          ),
        );
      } catch (error: unknown) {
        return replyOwnRefusal(reply, error);
      }
    }
    seen.push(request.url);
    return selectRelationshipPipeline(
      rows,
      { ...query, sort: undefined },
      "scope",
    );
  });
  return { app, seen, asked };
}

function notFound(reply: FastifyReply, requestId: string) {
  const problem = createProblemDetails({
    code: "RESOURCE_NOT_FOUND",
    requestId,
  });
  return reply.status(problem.status).type(PROBLEM_CONTENT_TYPE).send(problem);
}

const get = (
  app: ReturnType<typeof server>["app"],
  query: string,
  token = "own-token",
) =>
  app.inject({
    method: "GET",
    url: `${NETWORK_INVESTOR_PIPELINE_PATH}?${query}`,
    headers: {
      authorization: `Bearer ${token}`,
      "x-organisation-id": "d0000000-0000-4000-8000-000000000001",
    },
  });

const names = (body: unknown) =>
  RelationshipPipelineDtoSchema.parse(body).items.map(
    (item) => item.counterpart.name,
  );

describe("GET /v1/network/relationships/pipeline?sort=suitability", () => {
  it("ranks the page by Suitability, unknown last, ties in the API's own order", async () => {
    const rows = [1, 2, 3, 4].map(row);
    const { app, asked } = server(rows, [
      scored(1, 40),
      scored(2, null),
      scored(3, 90),
      scored(4, 40),
    ]);
    const response = await get(app, "sort=suitability");
    expect(response.statusCode).toBe(200);
    expect(names(response.json())).toEqual(["Co 3", "Co 1", "Co 4", "Co 2"]);
    const page = RelationshipPipelineDtoSchema.parse(response.json());
    expect(page.total).toBe(4);
    expect(page.nextCursor).toBeNull();
    expect(page.unicornAvailable).toBe(false);
    // Only the caller's own bearer and selection reach the Q API.
    expect(asked).toHaveLength(1);
    expect(asked[0]?.headers).toEqual({
      authorization: "Bearer own-token",
      "x-organisation-id": "d0000000-0000-4000-8000-000000000001",
    });
    await app.close();
  });

  it("pages by the API's own cursor, ranking each page on its own", async () => {
    const rows = [1, 2, 3].map(row);
    const { app } = server(rows, [scored(1, 10), scored(2, 20), scored(3, 99)]);
    const first = RelationshipPipelineDtoSchema.parse(
      (await get(app, "sort=suitability&pageSize=2")).json(),
    );
    expect(first.items.map((item) => item.counterpart.name)).toEqual([
      "Co 2",
      "Co 1",
    ]);
    expect(first.nextCursor).not.toBeNull();
    const second = await get(
      app,
      `sort=suitability&pageSize=2&cursor=${String(first.nextCursor)}`,
    );
    expect(names(second.json())).toEqual(["Co 3"]);
    await app.close();
  });

  it("with no Q API answer every row is unknown and the API's order stands", async () => {
    const rows = [1, 2, 3].map(row);
    const { app } = server(rows, []);
    expect(names((await get(app, "sort=suitability")).json())).toEqual([
      "Co 1",
      "Co 2",
      "Co 3",
    ]);
    await app.close();
  });

  it("a read refused as the caller is that read's answer, with no rows", async () => {
    const { app, asked } = server([1, 2].map(row), [scored(1, 50)]);
    const response = await get(app, "sort=suitability", "someone-else");
    expect(response.statusCode).toBe(404);
    expect(response.body).not.toContain("Co 1");
    expect(asked).toEqual([]);
    await app.close();
  });
});

describe("GET /v1/network/relationships/pipeline?sort=unicorn…", () => {
  const many = Array.from({ length: 60 }, (_, n) => row(n + 1));

  it("ranks the whole pipeline and pages it with its own cursor", async () => {
    const { app, seen } = server(
      many,
      many.map((_, n) => scored(n + 1, null, n + 1 === 60 ? 95 : n % 50)),
    );
    const response = await get(app, "sort=unicorn");
    expect(response.statusCode).toBe(200);
    const first = RelationshipPipelineDtoSchema.parse(response.json());
    // Read across two of the API's pages, ranked as one.
    expect(seen).toHaveLength(2);
    expect(first.items[0]?.counterpart.name).toBe("Co 60");
    expect(first.items).toHaveLength(50);
    expect(first.total).toBe(60);
    expect(first.totalExact).toBe(true);
    expect(first.unicornAvailable).toBe(true);
    expect(first.nextCursor).not.toBeNull();
    const second = RelationshipPipelineDtoSchema.parse(
      (
        await get(app, `sort=unicorn&cursor=${String(first.nextCursor)}`)
      ).json(),
    );
    expect(second.items).toHaveLength(10);
    expect(second.nextCursor).toBeNull();
    const ids = new Set(
      [...first.items, ...second.items].map((item) => item.relationshipId),
    );
    expect(ids.size).toBe(60);
    await app.close();
  });

  it("a floor keeps scored rows at or above it; insufficient keeps the unscored", async () => {
    const rows = [1, 2, 3].map(row);
    const { app } = server(rows, [
      scored(1, null, 30),
      scored(2, null, 85),
      scored(3, null, null),
    ]);
    expect(names((await get(app, "sort=unicorn-80")).json())).toEqual(["Co 2"]);
    expect(names((await get(app, "sort=unicorn-insufficient")).json())).toEqual(
      ["Co 3"],
    );
    const empty = RelationshipPipelineDtoSchema.parse(
      (await get(app, "sort=unicorn-60&state=PASSED")).json(),
    );
    expect(empty.items).toEqual([]);
    await app.close();
  });

  it("not entitled (no Unicorn Potential sent): the usual first page, no next", async () => {
    const { app } = server(
      many,
      many.map((_, n) => scored(n + 1, 50)),
    );
    const page = RelationshipPipelineDtoSchema.parse(
      (await get(app, "sort=unicorn-40")).json(),
    );
    expect(page.items).toHaveLength(50);
    expect(page.items[0]?.counterpart.name).toBe("Co 1");
    expect(page.nextCursor).toBeNull();
    expect(page.unicornAvailable).toBe(false);
    await app.close();
  });

  it("refuses a cursor from another view or made up", async () => {
    const { app } = server(
      many,
      many.map((_, n) => scored(n + 1, null, n)),
    );
    const first = RelationshipPipelineDtoSchema.parse(
      (await get(app, "sort=unicorn")).json(),
    );
    for (const cursor of [String(first.nextCursor), "bm90LWEtY3Vyc29y"]) {
      const response = await get(app, `sort=unicorn-scored&cursor=${cursor}`);
      expect(response.statusCode, cursor).toBeGreaterThanOrEqual(400);
      expect(response.statusCode, cursor).toBeLessThan(500);
    }
    await app.close();
  });
});

describe("the Q API scores read", () => {
  it("carries only the caller's headers, in batches; a failure is none known", async () => {
    const seen: { url: string; headers: unknown }[] = [];
    const read = createQFitScores({
      baseUrl: "https://q.test/",
      fetch: (input, init) => {
        seen.push({
          url:
            typeof input === "string"
              ? input
              : input instanceof URL
                ? input.href
                : input.url,
          headers: init?.headers,
        });
        return Promise.resolve(
          seen.length === 1
            ? Response.json({ items: "not a list" })
            : new Response("", { status: 503 }),
        );
      },
    });
    const ids = Array.from({ length: 51 }, (_, n) => companyId(n + 1));
    const headers = { authorization: "Bearer own-token" };
    expect(await read(headers, ids)).toEqual([]);
    expect(seen).toHaveLength(2);
    expect(
      seen[0]?.url.startsWith("https://q.test/v1/fit/companies?ids="),
    ).toBe(true);
    expect(seen.every((call) => call.headers === headers)).toBe(true);
    expect(
      await createQFitScores({ baseUrl: undefined })(headers, ids),
    ).toEqual([]);
  });
});
