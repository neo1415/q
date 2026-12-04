import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { getFitTop } from "@capital-q/api-client";

import { PageContainer } from "@/components/app-shell/page-container";
import { FitTopView, type FitTopState } from "@/features/fit/fit-top-view";
import { qApiSession, resolveOwnContext } from "@/features/q/context";
import { QSection } from "@/features/q/q-section";
import { serverT } from "@/features/i18n/server";
import { BackLink } from "@/features/company/back-link";

export const metadata: Metadata = { title: "Your top three" };
export const dynamic = "force-dynamic";

/**
 * "Q, give me the top three" (brief B2; ADR 0052): the investor's own
 * candidates ranked by fit with their mandate, side by side. Read under
 * their own session from the Q API; the same comparison Q's
 * `fit_top_candidates` tool returns.
 */
export default async function FitTopPage() {
  const t = await serverT();
  const context = await resolveOwnContext();
  if (context.kind !== "INVESTOR") redirect("/investors");
  return (
    <PageContainer>
      <QSection id="top" kind="COMPANY_LIST" label={t("your top companies")}>
        <BackLink fallbackHref="/investors" label={t("Company requests")} />
        <FitTopView state={await topState()} />
      </QSection>
    </PageContainer>
  );
}

async function topState(): Promise<FitTopState> {
  const session = await qApiSession();
  if (session === null) return { kind: "ERROR" };
  try {
    const comparison = await getFitTop(session, 3);
    // The Q API says NO_MANDATE itself (audit item 4).
    return comparison.state === "NO_MANDATE"
      ? { kind: "NO_MANDATE" }
      : { kind: "READY", comparison };
  } catch {
    return { kind: "ERROR" };
  }
}
