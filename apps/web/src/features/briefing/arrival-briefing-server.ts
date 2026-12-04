import "server-only";

import { z } from "zod";

import { getArrivalBriefing, type ApiSession } from "@capital-q/api-client";
import { ArrivalBriefingRequestSchema } from "@capital-q/contracts";

import { serverUiLanguage } from "@/features/i18n/server";
import { qApiSession } from "@/features/q/context";

import type { ArrivalData } from "./arrival";

/**
 * The arrival briefing's read on the server, under the person's own
 * session: the route the browser asks (`/api/q-arrival`) and the server
 * action both come here. Since mobile phase 2 (owner 4 Dec 2026) the Q API
 * assembles the briefing (`POST /v1/q/arrival/briefing`), so the web and a
 * phone are told the same thing; this only passes on what the browser
 * remembers. Input from the browser is validated here, and the answer
 * again against the contract (api-client).
 */

const SinceInput = z.string().datetime({ offset: true }).nullable();
const BrowserInput = z
  .object({
    /** Held drafts this browser dismissed on Work (audit D-E6). */
    dismissedHeld: z.array(z.string().max(80)).max(200).optional(),
    /** Companies earlier arrivals showed here; null: none remembered. */
    seenMatches: z.array(z.string().uuid()).max(200).nullable().optional(),
  })
  .strict()
  .optional();
export type ArrivalBrowserInput = z.input<typeof BrowserInput>;

/**
 * The read itself, for a given Q API session (a test passes a fake fetch
 * on the session). Null when the input is not valid or the Q API could not
 * answer: the briefing is then absent, never invented.
 */
export async function readArrivalBriefingWith(
  session: ApiSession | null,
  rawSince: unknown,
  rawBrowser: unknown,
  language: string | null,
): Promise<ArrivalData | null> {
  const since = SinceInput.safeParse(rawSince);
  const browser = BrowserInput.safeParse(rawBrowser);
  if (!since.success || !browser.success || session === null) return null;
  const request = ArrivalBriefingRequestSchema.safeParse({
    since: since.data,
    ...(browser.data === undefined ? {} : { browser: browser.data }),
    ...(language === null ? {} : { language }),
  });
  // A language tag the contract does not take is left out (stored words).
  const body = request.success
    ? request.data
    : {
        since: since.data,
        ...(browser.data === undefined ? {} : { browser: browser.data }),
      };
  return getArrivalBriefing(session, body).catch(() => null);
}

export async function readArrivalBriefing(
  /** Browser input, validated here: an ISO time or null. */
  rawSince: unknown,
  /** Browser input, validated here (`ArrivalBrowserInput`). */
  rawBrowser?: unknown,
): Promise<ArrivalData | null> {
  const [session, language] = await Promise.all([
    qApiSession(),
    serverUiLanguage().catch(() => null),
  ]);
  return readArrivalBriefingWith(session, rawSince, rawBrowser, language);
}
