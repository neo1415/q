import "server-only";

import { getArrivalBriefing, type ApiSession } from "@capital-q/api-client";
import type { HomeBlock, HomeBlockPart } from "@capital-q/contracts";

import { qApiSession } from "@/features/q/context";

/**
 * Home's block, read from the Q API under the person's own session (page
 * loaders item 1): the arrival briefing's `home`, alone (`only`), so the
 * page never waits on the arrival's own reads. Null when the Q API could
 * not answer: Home then knows nothing, and says nothing as if it did.
 */
export async function readHomeBlockWith(
  session: ApiSession | null,
  parts: readonly HomeBlockPart[],
): Promise<HomeBlock | null> {
  if (session === null) return null;
  const read = await getArrivalBriefing(session, {
    since: null,
    home: { parts: [...parts], only: true },
  }).catch(() => null);
  return read?.home ?? null;
}

export async function readHomeBlock(
  parts: readonly HomeBlockPart[],
): Promise<HomeBlock | null> {
  return readHomeBlockWith(await qApiSession(), parts);
}
