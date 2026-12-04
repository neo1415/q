import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { loadWebServerConfig } from "@capital-q/config/web";
import { fetchMe, getMeContext } from "@capital-q/api-client";
import type { QArrivalDecision } from "@capital-q/contracts";

import { qApiSession, resolveMyOrganisations } from "@/features/q/context";
import { WelcomeScreen } from "@/features/welcome/welcome-screen";
import { WorkspaceChoice } from "@/features/welcome/workspace-choice";
import { AdoptSignupName } from "@/features/welcome/adopt-signup-name";
import { PendingInvitations } from "@/features/team/pending-invitations";
import { accountDetails } from "@/auth/account-details";
import { getSessionAccessToken } from "@/auth/session";
import {
  RegistrationJourneySchema,
  WORKSPACE_CHOSEN_COOKIE,
} from "@/auth/registration";

export const metadata: Metadata = {
  title: "Welcome",
  robots: { index: false },
};

export const dynamic = "force-dynamic";

/**
 * Arrival (CQ-Q-VOICE-001 rework). A person Capital Q has onboarded goes
 * straight to the Q page (Home); anyone else meets Q, which onboards them
 * first.
 * `?again=1` lets anyone come back to it.
 */
export default async function WelcomePage({
  searchParams,
}: {
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const config = loadWebServerConfig();
  const params = await searchParams;
  if (config.qApiBaseUrl === undefined) {
    redirect("/discover");
  }
  // Founder decision 2026-10-03 (demo audit): whoever is set up lands on
  // the Q page, Home, for both roles; so does somebody whose setup is
  // unfinished (owner 2026-10-16). Somebody with more than one workspace
  // picks one on arrival, and somebody who chose a journey at registration
  // is not asked "raising or investing?" again. The rule is the Q API's
  // (`arrival` on `GET /v1/q/me/context`, page loaders item 5); this page
  // passes on what only the browser knows.
  const [qSession, signedUpWith, jar] = await Promise.all([
    qApiSession(),
    accountDetails(),
    cookies(),
  ]);
  const signUpPath = RegistrationJourneySchema.safeParse(params["journey"]);
  const me =
    qSession === null
      ? null
      : await getMeContext(qSession, {
          workspaceChosen:
            jar.get(WORKSPACE_CHOSEN_COOKIE)?.value === "1" ? "1" : "0",
          again: params["again"] === "1" ? "1" : "0",
          ...(signUpPath.success ? { journey: signUpPath.data } : {}),
        }).catch(() => null);
  // Not known (the Q API did not answer): the welcome, which never traps
  // anybody, as an UNKNOWN onboarding state always was.
  const arrival: QArrivalDecision = me?.arrival ?? {
    kind: "WELCOME",
    journey: null,
  };
  if (arrival.kind === "HOME") redirect("/home");
  let knownName: string | null = null;
  let knownOrganisation: string | null = null;
  // Back, as opposed to here for the first time: the profile already
  // carries a name of its own.
  let returning = false;
  // The sign-up name is copied to the profile after the page is on screen
  // (`AdoptSignupName`, an explicit idempotent write the API makes only
  // when the profile has none), never during this render.
  let adoptName = false;
  const accessToken = await getSessionAccessToken();
  if (accessToken !== null && config.apiBaseUrl !== undefined) {
    knownOrganisation = signedUpWith.organisationName;
    try {
      const profile = await fetchMe({
        baseUrl: config.apiBaseUrl,
        accessToken,
      });
      returning = profile.user.displayName !== null;
      knownName = profile.user.displayName ?? signedUpWith.displayName;
      adoptName = !returning && signedUpWith.displayName !== null;
    } catch {
      // Not knowing their name is a worse greeting, never a failure.
      knownName = signedUpWith.displayName;
    }
  }
  const adopt = adoptName ? <AdoptSignupName /> : null;
  if (arrival.kind === "CHOOSE_WORKSPACE") {
    const workspaces = await resolveMyOrganisations();
    return (
      <>
        {adopt}
        <WorkspaceChoice name={knownName} workspaces={workspaces} />
      </>
    );
  }
  return (
    <>
      {adopt}
      <WelcomeScreen
        journey={arrival.journey}
        knownName={knownName}
        knownOrganisation={knownOrganisation}
        returning={returning}
        invitations={<PendingInvitations />}
      />
    </>
  );
}
