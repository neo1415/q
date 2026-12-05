import type { FastifyInstance, FastifyRequest } from "fastify";

import {
  NETWORK_INVESTOR_PIPELINE_PATH,
  RANKED_PIPELINE_MAX_PAGES,
  RANKED_PIPELINE_PAGE_SIZE,
  RelationshipPipelineDtoSchema,
  type RankedPipelineSort,
  type RelationshipPipelineDto,
  type RelationshipPipelineRankedQuery,
} from "@capital-q/contracts";
import { RelationshipPipelineQueryError } from "@capital-q/network";
import {
  hasUnicornScores,
  pipelineScoresById,
  suitabilityPage,
  unicornPipelinePage,
} from "@capital-q/network/ranking";

import { ownReader } from "./own-reads.js";
import type { QFitScores } from "../q/fit-scores-client.js";

/**
 * The investor pipeline's ranked orders (mobile page loaders, 5 Dec 2026;
 * the web page ranked them itself): `sort=suitability` ranks one API page
 * (the widest unless asked) and keeps the API's own cursor; a Unicorn
 * Potential view reads the whole authorised pipeline, up to
 * RANKED_PIPELINE_MAX_PAGES pages, ranks it and pages it with this route's
 * own opaque cursor. The pages are this route's plain order, read in
 * process as the caller; the scores are the Q API's for this reader.
 */

/** Only the caller's own credentials and selection go to the Q API. */
const CARRIED = ["authorization", "x-organisation-id"] as const;

function encodeCursor(view: string, at: number, scope: string): string {
  return Buffer.from(JSON.stringify({ v: view, at, scope })).toString(
    "base64url",
  );
}

/** A Unicorn view's position: its own cursor, bound to the view and scope. */
function cursorPosition(
  cursor: string | undefined,
  view: string,
  scope: string,
): number {
  if (cursor === undefined) return 0;
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
  } catch {
    throw new RelationshipPipelineQueryError();
  }
  if (
    typeof parsed !== "object" ||
    parsed === null ||
    !("v" in parsed && "at" in parsed && "scope" in parsed) ||
    parsed.v !== view ||
    parsed.scope !== scope ||
    typeof parsed.at !== "number" ||
    !Number.isInteger(parsed.at) ||
    parsed.at < 0 ||
    parsed.at > RANKED_PIPELINE_MAX_PAGES * RANKED_PIPELINE_PAGE_SIZE
  ) {
    throw new RelationshipPipelineQueryError();
  }
  return parsed.at;
}

export async function readRankedPipeline(
  app: FastifyInstance,
  request: FastifyRequest,
  query: RelationshipPipelineRankedQuery & {
    readonly sort: RankedPipelineSort;
  },
  fitScores: QFitScores,
): Promise<RelationshipPipelineDto> {
  const read = ownReader(app, request);
  const headers: Record<string, string> = {};
  for (const name of CARRIED) {
    const value = request.headers[name];
    if (typeof value === "string") headers[name] = value;
  }
  const pageOf = (pageSize: number, cursor: string | undefined) => {
    const params = new URLSearchParams();
    if (query.q !== undefined) params.set("q", query.q);
    if (query.state !== undefined) params.set("state", query.state);
    params.set("pageSize", String(pageSize));
    if (cursor !== undefined) params.set("cursor", cursor);
    return read(
      `${NETWORK_INVESTOR_PIPELINE_PATH}?${params.toString()}`,
      RelationshipPipelineDtoSchema,
    );
  };
  const scoresOf = async (items: RelationshipPipelineDto["items"]) =>
    pipelineScoresById(
      await fitScores(
        headers,
        items
          .filter((item) => item.counterpart.kind === "COMPANY")
          .map((item) => item.counterpart.id),
      ),
    );
  if (query.sort === "suitability") {
    const page = await pageOf(
      query.pageSize ?? RANKED_PIPELINE_PAGE_SIZE,
      query.cursor,
    );
    const scores = await scoresOf(page.items);
    const rankedPage = suitabilityPage(page, scores);
    return {
      ...rankedPage,
      items: [...rankedPage.items],
      unicornAvailable: hasUnicornScores(scores),
    };
  }
  // The whole pipeline, the API's own pages in its order; `nextCursor`
  // stays non-null only when the read stopped short ("up to").
  const first = await pageOf(RANKED_PIPELINE_PAGE_SIZE, undefined);
  const from = cursorPosition(query.cursor, query.sort, first.scope);
  const items = [...first.items];
  let next = first.nextCursor;
  for (
    let page = 1;
    next !== null && page < RANKED_PIPELINE_MAX_PAGES;
    page += 1
  ) {
    const more = await pageOf(RANKED_PIPELINE_PAGE_SIZE, next);
    items.push(...more.items);
    next = more.nextCursor;
  }
  const whole = { ...first, items, nextCursor: next };
  const scores = await scoresOf(items);
  const { next: after, ...view } = unicornPipelinePage(
    whole,
    scores,
    query.sort,
    from,
    RANKED_PIPELINE_PAGE_SIZE,
  );
  return {
    ...view,
    items: [...view.items],
    unicornAvailable: hasUnicornScores(scores),
    nextCursor:
      after === null ? null : encodeCursor(query.sort, after, first.scope),
  };
}
