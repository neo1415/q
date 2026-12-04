"use server";

import { randomUUID } from "node:crypto";

import { z } from "zod";

import {
  ApiProblemError,
  saveMyFounderBackground,
} from "@capital-q/api-client";
import {
  BUSINESS_TITLE_MAX_LENGTH,
  FOUNDER_SUMMARY_MAX_LENGTH,
} from "@capital-q/contracts";

import { apiSession, resolveOwnContext } from "@/features/q/context";

/**
 * F4: the founder's own background from /profile: their title at the
 * company, previous roles and education. Their own record only: the
 * company is the context the server resolves, never one the browser names.
 *
 * The save (profile write, then the title with the relationship their
 * membership already holds) is api's app action
 * `company.founder_background.me.save` (mobile 2026-12-04, the same route a
 * phone calls); this is a thin caller that keeps only its own words.
 */
export type BackgroundResult =
  | { readonly ok: true; readonly version: number | null }
  | { readonly ok: false; readonly message: string };

const Input = z
  .object({
    businessTitle: z.string().trim().max(BUSINESS_TITLE_MAX_LENGTH),
    previousRoles: z.string().trim().max(FOUNDER_SUMMARY_MAX_LENGTH),
    education: z.string().trim().max(FOUNDER_SUMMARY_MAX_LENGTH),
    titleChanged: z.boolean(),
    summariesChanged: z.boolean(),
    expectedVersion: z.number().int().min(1).nullable(),
  })
  .strict();

const blank = (value: string) => (value === "" ? null : value);

export async function saveFounderBackgroundAction(
  raw: unknown,
): Promise<BackgroundResult> {
  const parsed = Input.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, message: "That's longer than we can keep." };
  }
  const input = parsed.data;
  const context = await resolveOwnContext();
  const session = await apiSession();
  if (context.kind !== "FOUNDER" || session === null) {
    return { ok: false, message: "Sign in to your company to edit this." };
  }
  try {
    const saved = await saveMyFounderBackground(
      session,
      context.companyId,
      {
        ...(input.titleChanged
          ? { businessTitle: blank(input.businessTitle) }
          : {}),
        ...(input.summariesChanged
          ? {
              summaries: {
                ...(input.expectedVersion === null
                  ? {}
                  : { expectedVersion: input.expectedVersion }),
                professionalSummary: blank(input.previousRoles),
                backgroundSummary: blank(input.education),
              },
            }
          : {}),
      },
      randomUUID(),
    );
    return { ok: true, version: saved.profileVersion ?? input.expectedVersion };
  } catch (error: unknown) {
    if (error instanceof ApiProblemError && error.status === 409) {
      return {
        ok: false,
        message: "This changed since the page was opened. Reload to see it.",
      };
    }
    return {
      ok: false,
      message:
        error instanceof ApiProblemError &&
        error.status < 500 &&
        error.problem?.detail !== undefined
          ? error.problem.detail
          : "That didn't save. Try again.",
    };
  }
}
