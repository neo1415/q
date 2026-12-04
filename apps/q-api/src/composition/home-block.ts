import {
  discoverCompanies,
  discoverInvestors,
  fetchMe,
  getCompanyPitch,
  getCurrentOnboardingSession,
  getKyb,
  getMarketplaceReadiness,
  getRehearsalPartners,
  listCompanyRelationships,
  listDocuments,
  listIncomingInterest,
  listInvestorRelationships,
  listOnboardingInterviewTurns,
  listPendingQApprovals,
  listQArtifacts,
  listRelationshipBriefs,
  peekBriefingOnboardingNudge,
  type ApiSession,
} from "@capital-q/api-client";
import type { HomeBlock, HomeBlockRequest } from "@capital-q/contracts";
import {
  readHome,
  type ArrivalOwnContext,
  type HomeReads,
  type JourneyView,
} from "@capital-q/q-core/arrival";

import { signupContextFromToken } from "../voice/interview-steps.js";

/**
 * Home's block on the arrival briefing (page loaders item 1, 5 Dec 2026),
 * assembled by the Q API so a phone and the web are told the same thing.
 *
 * Each source is the same public read the web's Home loader made, under
 * the person's own bearer token: the Capital Q API's over HTTP, the Q
 * API's own routes in process (`q`, served by Fastify `inject`, so every
 * hook and the Context Firewall run as for any caller). Nothing here
 * takes an actor, tenant or organisation from the request, and nothing
 * reads another context's tables. The composition and its per-read
 * budgets are q-core's `readHome`; no model is called and no words are
 * composed.
 */

/** How far into the slate the briefing looks for pitches. */
const BRIEFING_SLATE_LOOK = 12;
/** Q's last few interview lines: enough to find the waiting question. */
const TURNS_READ = 5;

type Journey = "founder" | "investor";
type SetupView = Awaited<ReturnType<typeof getCurrentOnboardingSession>>;

/** The reads `readHome` composes, each the person's own. */
export function homeReadsFor(input: {
  readonly api: ApiSession;
  readonly q: ApiSession;
  readonly accessToken: string;
  /** The context, shared with the arrival briefing's own reads. */
  readonly context: () => Promise<ArrivalOwnContext>;
}): HomeReads {
  const { api, q } = input;
  // Each journey's session once, for the arrival rule and the setup facts.
  const sessions = new Map<Journey, Promise<SetupView>>();
  const sessionOf = (journey: Journey): Promise<SetupView> => {
    let read = sessions.get(journey);
    if (read === undefined) {
      read = getCurrentOnboardingSession(api, journey);
      sessions.set(journey, read);
    }
    return read;
  };
  return {
    context: input.context,
    journeys: () =>
      Promise.all(
        (["founder", "investor"] as const).map(
          async (journey): Promise<JourneyView> => {
            try {
              const value = await sessionOf(journey);
              return { journey, view: { status: "fulfilled", value } };
            } catch (reason: unknown) {
              return { journey, view: { status: "rejected", reason } };
            }
          },
        ),
      ),
    setupSession: (journey) => sessionOf(journey),
    // The name they registered with, from their verified token's metadata.
    signupName: () => signupContextFromToken(input.accessToken).displayName,
    profileName: async () =>
      (
        await fetchMe({
          baseUrl: api.baseUrl,
          accessToken: api.accessToken,
          fetch: api.fetch,
        })
      ).user.displayName,
    companySlatePeek: () => discoverCompanies(api, { limit: 1 }),
    investorSlatePeek: () => discoverInvestors(api, { limit: 1 }),
    pitch: (companyId) => getCompanyPitch(api, companyId),
    artifacts: (companyId) =>
      listQArtifacts(q, { subjectId: companyId, limit: 20 }),
    documents: (companyId) => listDocuments(api, { companyId }),
    interviewTurns: (sessionId) =>
      listOnboardingInterviewTurns(api, sessionId, TURNS_READ),
    kyb: () => getKyb(api),
    pendingApprovals: () => listPendingQApprovals(q),
    investorRelationships: () => listInvestorRelationships(api),
    companyRelationships: (companyId) =>
      listCompanyRelationships(api, companyId),
    relationshipBriefs: (query) => listRelationshipBriefs(api, query),
    incomingInterest: (companyId) => listIncomingInterest(api, companyId),
    readiness: (companyId) => getMarketplaceReadiness(api, companyId),
    companySlate: () => discoverCompanies(api, { limit: BRIEFING_SLATE_LOOK }),
    // A read: the client claims the reminder once its card is seen.
    setupNudge: async () => (await peekBriefingOnboardingNudge(api)).nudge,
    rehearsalPartners: () => getRehearsalPartners(q),
  };
}

/** Home's block for the person whose token this is. */
export function assembleHomeBlock(
  reads: HomeReads,
  request: HomeBlockRequest,
  now: number,
): Promise<HomeBlock> {
  return readHome(reads, { parts: request.parts, now: new Date(now) });
}
