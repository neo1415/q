import type { Metadata } from "next";
import Link from "next/link";

import {
  getCompanyAssumptions,
  getCompanyDataRoom,
  getCompanyDeck,
  getCompanyProfile,
  getCompanyProfileViewer,
  listClaimableCompanies,
  listCompanyFounders,
} from "@capital-q/api-client";
import {
  COMPANY_FOUNDERS_LIMIT,
  type CompanyProfileViewerDto,
  type FounderPersonDto,
} from "@capital-q/contracts";
import { buttonClassName } from "@capital-q/ui/button";
import { EmptyState } from "@capital-q/ui/states";

import { PageContainer } from "@/components/app-shell/page-container";
import {
  CompanyProfileView,
  profileTabOf,
  type ProfileTab,
} from "@/features/company/company-profile-view";
import { apiSession } from "@/features/q/context";
import { BackLink } from "@/features/company/back-link";
import { EngagementView } from "@/features/engagement/engagement-view";
import {
  ProfileOpenTabQSection,
  ProfileTabQSection,
  ProfileTabs,
} from "@/features/company/profile-tabs";
import { QSection } from "@/features/q/q-section";
import { ArrivalFacts } from "@/features/q/arrival-news-line";
import { companyArrivalFacts } from "@/features/q/arrival-page-facts";
import { QPageSubject } from "@/features/q/q-subject";
import { serverT } from "@/features/i18n/server";

export const metadata: Metadata = { title: "Company" };
export const dynamic = "force-dynamic";

/**
 * One company, as THIS reader may see it (CQ-WEB-022; founder request
 * 2026-10-02: the profile opened from Discover).
 *
 * The read is the API's profile, which decides who is reading and so what
 * the page receives: an investor gets the overview (the network
 * projection, the raise only where it is disclosed to them, the deck only
 * where the company shared it with them) and the decisions; a founder
 * looking at another company gets its identity and the videos opened to
 * the network, and nothing to act on. The page renders what it was given;
 * hiding is never the authorisation. A company the reader may not see is
 * one plain not-found.
 *
 * Back returns to Discover, where the feed controller restores the same
 * card from the position it persisted (doc 20 §146).
 *
 * Mobile page loaders (5 Dec 2026): the reader's own standing (interest,
 * relationship, diligence titles, the questions route, calls, sector
 * labels, arrival values) is the API's `GET .../profile/viewer`, read
 * beside the profile; the founders' pages are one read. This page only
 * words and lays out what it is given.
 */
export default async function CompanyPage({
  params,
  searchParams,
}: {
  readonly params: Promise<{ readonly companyId: string }>;
  readonly searchParams?: Promise<{
    readonly tab?: string | string[];
    readonly as?: string | string[];
  }>;
}) {
  const t = await serverT();
  const { companyId } = await params;
  const session = await apiSession();

  const [profile, standing] =
    session === null
      ? [null, null]
      : await Promise.all([
          getCompanyProfile(session, companyId).catch(() => null),
          getCompanyProfileViewer(session, companyId).catch(() => null),
        ]);

  if (profile === null && session !== null) {
    // F3 (2026-10-08): a founder with no organisation yet opening their own
    // company's page. If it is a company they may see and claim (or join),
    // say so instead of "not available".
    const claimable = await listClaimableCompanies(session, companyId)
      .then((result) => result.companies[0] ?? null)
      .catch(() => null);
    if (claimable !== null && !claimable.yours) {
      const join = claimable.members > 0;
      return (
        <PageContainer>
          <BackLink fallbackHref="/discover" label={t("Discover")} />
          <EmptyState
            title={
              join
                ? `Do you work at ${claimable.name}?`
                : `Is ${claimable.name} your company?`
            }
            description={
              claimable.requested
                ? "Your request is in. Capital Q checks it and lets you know; the company's page opens to you once you're in."
                : join
                  ? "Its team is already on Capital Q. Ask them to let you in, and the company's page opens to you."
                  : "Nobody has claimed it on Capital Q yet. Claim it with a work email or a registry document, and once it's approved it's yours to run."
            }
          />
          {claimable.requested ? null : (
            <div className="mt-4 flex justify-center">
              <Link
                href={`/gateq?tab=claim&q=${encodeURIComponent(claimable.name)}`}
                className={buttonClassName("primary")}
              >
                {join ? "Ask to join" : "Claim this company"}
              </Link>
            </div>
          )}
        </PageContainer>
      );
    }
  }

  if (profile === null || session === null) {
    return (
      <PageContainer>
        <BackLink fallbackHref="/discover" label={t("Discover")} />
        <EmptyState
          title={t("This company isn't available to you.")}
          description={t(
            "It may not be discoverable, or it may no longer exist. Nothing is wrong with your account.",
          )}
        />
      </PageContainer>
    );
  }

  const investor = profile.viewer === "INVESTOR";
  // The API's viewer facts; an unreadable answer is "none known", as each
  // of its parts is when the API could not read it.
  const viewer: CompanyProfileViewerDto = standing ?? {
    companyId: profile.companyId,
    viewer: profile.viewer,
    interest: null,
    relationship: null,
    connected: false,
    met: false,
    questionsRoute: { kind: "NOT_CONNECTED" },
    diligence: null,
    meetings: null,
    sectorLabels: [],
    arrival:
      profile.viewer === "OWNER"
        ? null
        : { deckVersion: null, openDocuments: null },
    unavailable: [],
  };
  const diligence =
    viewer.diligence === null
      ? null
      : {
          href: `/relationships/company/${encodeURIComponent(profile.companyId)}#diligence`,
          titles: viewer.diligence.titles,
        };

  // A founder viewing another company has only the Elevator; anyone else
  // opens on the overview, or the tab the URL names (A1).
  const query = await searchParams;
  const requested = profileTabOf(
    typeof query?.tab === "string" ? query.tab : undefined,
  );
  const tab: ProfileTab =
    profile.overview === null ? "elevator" : (requested ?? "overview");
  // Each tab's read is the API's, for this reader. Every tab arrives with
  // the page so switching tabs happens in place (ProfileTabs): the data
  // room is read now (its size is in the tab bar); the deck (whose team
  // facts the Team tab shows) and the assumptions stream into their own
  // panels and never hold the page.
  const deck =
    profile.overview !== null
      ? getCompanyDeck(session, profile.companyId).catch(() => null)
      : null;
  // Q.07: the investor's assumptions to test, built by the API from what
  // this investor may see (confirmed readings only); never for others.
  // Read beside the data room, each the API's own authorisation, each
  // failing to "none".
  const [assumptions, dataRoom] = await Promise.all([
    investor && profile.overview !== null
      ? getCompanyAssumptions(session, profile.companyId).catch(() => null)
      : null,
    profile.overview !== null
      ? getCompanyDataRoom(session, profile.companyId).catch(() => null)
      : null,
  ]);
  // The founders' own pages (identity checked or not), by position, for the
  // Team tab: one streamed read, and only what each founder page allows
  // this reader.
  const founderCount = Math.min(
    profile.overview?.team.filter((member) => member.isFounder).length ?? 0,
    COMPANY_FOUNDERS_LIMIT,
  );
  const founders: Promise<readonly (FounderPersonDto | null)[]> =
    founderCount === 0
      ? Promise.resolve([])
      : listCompanyFounders(session, profile.companyId)
          .then(({ items }) =>
            Array.from(
              { length: founderCount },
              (_, index) =>
                items.find((person) => person.position === index + 1) ?? null,
            ),
          )
          .catch(() => []);

  return (
    <PageContainer className="flex flex-col gap-6">
      {/* Q room R1: the profile, its open tab (said by ProfileTabs, as it
          changes) and the data room's size. */}
      <ProfileTabs
        base={`/company/${encodeURIComponent(profile.companyId)}`}
        initial={tab}
        available={
          profile.overview === null
            ? ["elevator"]
            : ["overview", "diligence", "elevator", "dataroom", "deck", "team"]
        }
        focus={{ kind: "COMPANY", id: profile.companyId }}
      >
        <QPageSubject
          subject={{
            kind: "COMPANY",
            companyId: profile.companyId,
            label: profile.canonicalName,
            scope: "network_visible",
          }}
        />
        <QSection
          id="profile"
          kind="COMPANY_PROFILE"
          refs={[{ kind: "COMPANY", id: profile.companyId }]}
          total={1}
          label={`${profile.canonicalName} profile`}
        />
        {/* Q Workspace W2: the open tab, as a section Q can name. */}
        <ProfileOpenTabQSection
          id="overview"
          kind="COMPANY_PROFILE"
          on="overview"
          label={t("Overview")}
        />
        <ProfileOpenTabQSection
          id="diligence"
          kind="DILIGENCE"
          on="diligence"
          label={t("Diligence")}
        />
        <ProfileOpenTabQSection
          id="elevator"
          kind="ELEVATOR"
          on="elevator"
          label={t("Elevator")}
        />
        <ProfileOpenTabQSection
          id="deck"
          kind="DECK"
          on="deck"
          label={t("Pitch deck")}
        />
        <ProfileOpenTabQSection
          id="team"
          kind="TEAM"
          on="team"
          label={t("Team")}
        />
        {dataRoom === null ? null : (
          <ProfileTabQSection
            id="data-room"
            kind="DATA_ROOM"
            refs={
              // Stress 2026-10-28 (S02-post): an investor's documents open
              // to them ride too, so Q reads a shared deck in chat as the
              // job does. Ids only; the server reads each through the data
              // room's own view, as them, and drops what is not theirs.
              (dataRoom.viewer === "OWNER"
                ? dataRoom.documents
                : dataRoom.documents.filter(
                    (document) => document.access === "OPEN",
                  )
              )
                .slice(0, 12)
                .map((document) => ({
                  kind: "UPLOADED_DOCUMENT" as const,
                  id: document.documentId,
                }))
            }
            total={dataRoom.documents.length}
            labelOn="dataroom"
            label={`data room, ${String(dataRoom.documents.length)} files`}
          />
        )}
        {/* Their own company is not something they found in Discover. */}
        {profile.viewer === "OWNER" ? (
          <BackLink fallbackHref="/home" label="Q" />
        ) : (
          <BackLink fallbackHref="/discover" label={t("Discover")} />
        )}
        {/* Q Workspace §8 A1: a passive view, analytics only. */}
        {profile.viewer === "OWNER" ? null : (
          <EngagementView type="PROFILE_VIEW" companyId={profile.companyId} />
        )}
        {/* W5.2: what is new here since the investor last looked. */}
        {profile.viewer === "OWNER" ? null : (
          <ArrivalFacts
            page={`company:${profile.companyId}`}
            facts={companyArrivalFacts(viewer.arrival, profile.canonicalName)}
          />
        )}
        <CompanyProfileView
          translate={t}
          profile={profile}
          tab={tab}
          interest={viewer.interest}
          connected={viewer.connected}
          sectorLabels={viewer.sectorLabels}
          diligence={diligence}
          dataRoom={dataRoom}
          deck={deck}
          previewAsInvestor={query?.as === "investor"}
          assumptions={assumptions}
          questionsRoute={viewer.questionsRoute}
          meetings={viewer.meetings}
          met={viewer.met}
          founders={founders}
          relationshipState={viewer.relationship?.state ?? null}
        />
      </ProfileTabs>
    </PageContainer>
  );
}
