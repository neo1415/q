"use server";

import { z } from "zod";

import {
  ApiProblemError,
  getVisibilityState,
  listOwnFigures,
  listPublishedFigures,
  publishFigure,
  withdrawFigure,
  type ApiSession,
} from "@capital-q/api-client";
import {
  PublishFigureRequestSchema,
  WithdrawFigureRequestSchema,
  type OwnFigureDto,
  type PublishedFigureDto,
} from "@capital-q/contracts";

import { apiSession } from "@/features/q/context";

/**
 * A8 founder publish route (ADR 0083), server side. Server actions keep the
 * session token off the browser; the API decides whose company it is
 * (another company's figures are a 404) and binds the publication to the
 * exact figure shown. Each confirm carries one key, so a retry runs once.
 */
export type FigurePublicationsResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly message: string };

export type FigureAudienceOption = {
  readonly relationshipId: string;
  readonly name: string;
};

const Id = z.string().uuid();
const Key = z
  .string()
  .min(8)
  .max(200)
  .regex(/^[A-Za-z0-9:_-]+$/u);

async function run<T>(
  work: (session: ApiSession) => Promise<T>,
): Promise<FigurePublicationsResult<T>> {
  const session = await apiSession();
  if (session === null) {
    return { ok: false, message: "Sign in again to continue." };
  }
  try {
    return { ok: true, value: await work(session) };
  } catch (error: unknown) {
    return {
      ok: false,
      message:
        error instanceof ApiProblemError &&
        error.status < 500 &&
        error.problem?.detail !== undefined
          ? error.problem.detail
          : "Capital Q didn't answer. Try again.",
    };
  }
}

/** The founder's own figures, with who reads each, and their relationships. */
export async function ownFiguresAction(companyId: string): Promise<
  FigurePublicationsResult<{
    readonly figures: readonly OwnFigureDto[];
    readonly relationships: readonly FigureAudienceOption[];
  }>
> {
  if (!Id.safeParse(companyId).success) {
    return { ok: false, message: "That company isn't yours to read." };
  }
  return run(async (session) => {
    const [own, state] = await Promise.all([
      listOwnFigures(session, companyId),
      getVisibilityState(session, companyId).catch(() => null),
    ]);
    return {
      figures: own.figures,
      relationships: (state?.relationships ?? []).map((one) => ({
        relationshipId: one.relationshipId,
        name: one.name,
      })),
    };
  });
}

export async function publishFigureAction(
  companyId: string,
  request: unknown,
  key: string,
): Promise<FigurePublicationsResult<null>> {
  const parsed = PublishFigureRequestSchema.safeParse(request);
  if (
    !Id.safeParse(companyId).success ||
    !Key.safeParse(key).success ||
    !parsed.success
  ) {
    return { ok: false, message: "That figure can't be shared from here." };
  }
  return run(async (session) => {
    await publishFigure(session, companyId, parsed.data, key);
    return null;
  });
}

export async function withdrawFigureAction(
  companyId: string,
  request: unknown,
  key: string,
): Promise<FigurePublicationsResult<null>> {
  const parsed = WithdrawFigureRequestSchema.safeParse(request);
  if (
    !Id.safeParse(companyId).success ||
    !Key.safeParse(key).success ||
    !parsed.success
  ) {
    return { ok: false, message: "That figure can't be withdrawn from here." };
  }
  return run(async (session) => {
    await withdrawFigure(session, companyId, parsed.data, key);
    return null;
  });
}

/** An investor: the company-stated figures this company showed them. */
export async function publishedFiguresAction(
  companyId: string,
): Promise<FigurePublicationsResult<readonly PublishedFigureDto[]>> {
  if (!Id.safeParse(companyId).success) {
    return { ok: false, message: "That company isn't available here." };
  }
  return run(async (session) => {
    const out = await listPublishedFigures(session, companyId);
    return out.figures;
  });
}
