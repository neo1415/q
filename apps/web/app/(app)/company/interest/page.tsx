import type { Metadata } from "next";
import Link from "next/link";

import { listIncomingInterest } from "@capital-q/api-client";
import type { IncomingInterestDto } from "@capital-q/contracts";
import { buttonClassName } from "@capital-q/ui/button";
import { EmptyState } from "@capital-q/ui/states";

import {
  PageContainer,
  PageHeader,
} from "@/components/app-shell/page-container";
import { deploymentLabel } from "@/features/investors/investor-labels";
import {
  looksForSentence,
  matchMarks,
} from "@/features/investors/published-focus";
import {
  InterestCards,
  type InterestFacts,
} from "@/features/network/interest-cards";
import { apiSession, resolveOwnContext } from "@/features/q/context";
import { QSection } from "@/features/q/q-section";
import { serverT } from "@/features/i18n/server";
import { BackLink } from "@/features/company/back-link";

export const metadata: Metadata = { title: "Investor interest" };
export const dynamic = "force-dynamic";

/**
 * Investor interest in the founder's company (CQ-NET-011).
 *
 * The company is the person's own, resolved on the server; the list is
 * read through the API under their session, which answers only for the
 * company's members holding `company.interest.view`. An investor, or a
 * person with no company, has no inbox here.
 */
export default async function InvestorInterestPage() {
  const t = await serverT();
  const context = await resolveOwnContext();
  const session = await apiSession();

  const back = <BackLink fallbackHref="/home" label="Q" />;
  const header = (
    <>
      {back}
      <PageHeader
        title={t("Investor interest")}
        description={t("Accepting connects you. It isn’t an investment.")}
      />
    </>
  );

  if (context.kind === "INVESTOR") {
    // The investor's own side of interest is their relationships (R30 #16).
    return (
      <PageContainer>
        <QSection
          id="interest"
          kind="INTEREST_LIST"
          total={0}
          label={t("investor interest")}
        >
          {header}
          <EmptyState
            title={t("This is a founder's page.")}
            description={t(
              "Interest you have expressed, and each company's answer, is under Relationships.",
            )}
            action={
              <Link
                href="/relationships"
                className={buttonClassName("secondary")}
              >
                {t("Go to Relationships")}
              </Link>
            }
          />
        </QSection>
      </PageContainer>
    );
  }

  if (context.kind !== "FOUNDER" || session === null) {
    return (
      <PageContainer>
        <QSection
          id="interest"
          kind="INTEREST_LIST"
          total={0}
          label={t("investor interest")}
        >
          {header}
          <EmptyState
            title={t("Nothing to answer here.")}
            description={t(
              "Investor interest is addressed to a company. It appears here for the company's own team.",
            )}
            action={
              <Link href="/home" className={buttonClassName("secondary")}>
                {t("Back to Home")}
              </Link>
            }
          />
        </QSection>
      </PageContainer>
    );
  }

  const incoming = await listIncomingInterest(session, context.companyId).catch(
    () => null,
  );
  const facts = interestFacts(incoming?.items ?? []);
  return (
    <PageContainer>
      <div className="max-w-[820px]">
        <QSection
          id="interest"
          kind="INTEREST_LIST"
          refs={(incoming?.items ?? []).slice(0, 12).map((item) => ({
            kind: "INVESTOR_ORGANISATION" as const,
            id: item.investorOrganisationId,
          }))}
          total={incoming?.items.length ?? 0}
          label={t("investor interest")}
        >
          {/* The chosen design (interest, option 1): the title, then its
            two tabs, then the cards; no line under the title. */}
          {back}
          <h1 className="cq-title-xl mb-2.5 text-(--cq-text-primary)">
            {t("Investor interest")}
          </h1>
          {incoming === null ? (
            <EmptyState
              title={t("Investor interest couldn't load.")}
              description={t(
                "Nothing is wrong with your company. Capital Q didn't answer just now; try again in a moment.",
              )}
              action={
                <Link
                  href="/company/interest"
                  className={buttonClassName("secondary")}
                >
                  {t("Try again")}
                </Link>
              }
            />
          ) : (
            <InterestCards items={incoming.items} facts={facts} />
          )}
        </QSection>
      </div>
    </PageContainer>
  );
}

/**
 * What each interested investor publishes, as this founder may see it:
 * their declared deployment, what their Q Card says they look for, and
 * stage, sector and geography against their published gate and Discover's
 * declared-profile reasons. The API composes it on each item
 * (`investorView`, audit item 3); an investor the founder may not see in
 * Discover carries none, and the card then says "not known yet".
 */
function interestFacts(
  items: readonly IncomingInterestDto[],
): ReadonlyMap<string, InterestFacts> {
  return new Map(
    items.flatMap((item) => {
      const view = item.investorView;
      if (view === undefined) return [];
      return [
        [
          item.investorOrganisationId,
          {
            deployment: deploymentLabel(view.deploymentState),
            looksFor: looksForSentence(view.publishedFocus),
            matches: matchMarks(view.matches),
          },
        ] as const,
      ];
    }),
  );
}
