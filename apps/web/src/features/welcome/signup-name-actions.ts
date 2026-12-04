"use server";

import { adoptSignupName } from "@capital-q/api-client";

import { accountDetails } from "@/auth/account-details";
import { apiSession } from "@/features/q/context";

/**
 * The name typed at sign-up, onto the profile, once (page loaders item 5).
 *
 * The API decides: it writes only when the profile has no name and never
 * overwrites one, so calling this again is harmless. Nothing comes from
 * the browser: the name is the account's own, read here under the
 * person's session. A failure is a worse greeting next time, never an
 * error on the page.
 */
export async function adoptSignupNameAction(): Promise<void> {
  const [details, session] = await Promise.all([
    accountDetails(),
    apiSession(),
  ]);
  if (details.displayName === null || session === null) return;
  await adoptSignupName(session, { displayName: details.displayName }).catch(
    () => undefined,
  );
}
