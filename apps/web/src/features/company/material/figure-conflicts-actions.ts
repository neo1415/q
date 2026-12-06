"use server";

import { z } from "zod";

import {
  ApiProblemError,
  listFigureContradictions,
  settleFigureContradiction,
  type ApiSession,
} from "@capital-q/api-client";
import type { FigureContradictionDto } from "@capital-q/contracts";

import { apiSession } from "@/features/q/context";

/**
 * A8: the founder's figures that disagree, server side. Server actions
 * keep the session token off the browser; the API decides whose company
 * it is (another company's figures are a 404). A settlement carries a key
 * made once per confirm, so a retry settles once.
 */
export type FigureConflictsResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly message: string };

const Id = z.string().uuid();
const Key = z
  .string()
  .min(8)
  .max(200)
  .regex(/^[A-Za-z0-9:_-]+$/u);
const Settle = z
  .object({
    claimIds: z.array(Id).min(2).max(10),
    keep: Id.nullable(),
  })
  .strict();

async function run<T>(
  work: (session: ApiSession) => Promise<T>,
): Promise<FigureConflictsResult<T>> {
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

export async function figureConflictsAction(
  companyId: string,
): Promise<FigureConflictsResult<readonly FigureContradictionDto[]>> {
  if (!Id.safeParse(companyId).success) {
    return { ok: false, message: "That company isn't yours to read." };
  }
  return run(async (session) => {
    const out = await listFigureContradictions(session, companyId);
    return out.contradictions;
  });
}

export async function settleFigureConflictAction(
  companyId: string,
  request: unknown,
  key: string,
): Promise<FigureConflictsResult<null>> {
  const parsed = Settle.safeParse(request);
  if (
    !Id.safeParse(companyId).success ||
    !Key.safeParse(key).success ||
    !parsed.success
  ) {
    return { ok: false, message: "Those figures aren't waiting any more." };
  }
  return run(async (session) => {
    await settleFigureContradiction(session, companyId, parsed.data, key);
    return null;
  });
}
