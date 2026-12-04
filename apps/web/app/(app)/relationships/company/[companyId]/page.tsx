import type { Metadata } from "next";

import { CompanyPitch } from "@/features/discover/company-pitch";
import { QPageSubject } from "@/features/q/q-subject";
import { InvestorRelationshipActions } from "@/features/relationships/relationship-actions";
import {
  RelationshipDetail,
  RelationshipUnavailable,
} from "@/features/relationships/relationship-detail";
import { DecisionRecord } from "@/features/relationships/decision-record";
import { RelationshipNotes } from "@/features/relationships/relationship-notes";
import { RelationshipSideDetailsCard } from "@/features/relationships/relationship-side-details";
import { loadInvestorSideRelationship } from "@/features/relationships/relationship-page-data";
import {
  recordFitRead,
  recordGateqRead,
  recordDecision,
  recordNotesRead,
  recordSideDetailsRead,
  recordWorkRead,
} from "@/features/relationships/record-workspace-data";
import {
  FitAndInterest,
  PitchClaim,
  recordGateqSlot,
  recordWorkSlot,
} from "@/features/relationships/record-workspace-sections";
import { pitchTermsOf } from "@/features/relationships/record-workspace";
import { serverUiLanguage } from "@/features/i18n/server";
import { serverT } from "@/features/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await serverT();
  return { title: t("Relationship") };
}
export const dynamic = "force-dynamic";

/**
 * An investor organisation's relationship with one company (CQ-WEB-030).
 *
 * Every read is the investor's own, under their session: the company's
 * network projection for its name and context, the relationship through
 * the per-party fold (CQ-NET-012), and the organisation's own interest for
 * the one action this side has. The API authorises each; this page only
 * chooses what to say when one of them answers nothing.
 */
export default async function InvestorRelationshipPage({
  params,
}: {
  readonly params: Promise<{ readonly companyId: string }>;
}) {
  // The language for the server components below (serverTNow).
  await serverUiLanguage();

  const { companyId } = await params;
  // Fit and Q's work are their own reads, made beside the relationship's.
  const [loaded, fit, work] = await Promise.all([
    loadInvestorSideRelationship(companyId),
    recordFitRead(companyId),
    recordWorkRead(companyId),
  ]);
  if (loaded.kind === "UNAVAILABLE") {
    return <RelationshipUnavailable sentence={loaded.sentence} />;
  }
  // GateQ applications on this relationship, by its canonical id (lane G).
  // GateQ and this side's private notes: their own reads, side by side.
  // The decision's facts came with the record (no read of its own).
  const decision = recordDecision(loaded, "INVESTOR");
  const [gateq, notes, sideDetails] =
    loaded.relationship === null
      ? [null, null, null]
      : await Promise.all([
          recordGateqRead(loaded.relationship.relationshipId),
          recordNotesRead(loaded.relationship.relationshipId),
          recordSideDetailsRead(loaded.relationship.relationshipId),
        ]);
  const { relationship, own, counterpart } = loaded;

  // The investor's one action is expressing interest. Once it is
  // expressed, the state line already says where things stand, so the
  // control would only repeat it.
  const mayExpress =
    relationship === null || relationship.nextStep === "EXPRESS_INTEREST";

  return (
    <>
      <QPageSubject
        subject={
          relationship === null
            ? {
                kind: "COMPANY",
                companyId: loaded.companyId,
                label: counterpart,
                scope: "network_visible",
              }
            : {
                kind: "RELATIONSHIP",
                relationshipId: relationship.relationshipId,
                label: counterpart,
                scope: "relationship_shared",
              }
        }
      />
      <RelationshipDetail
        side="INVESTOR"
        counterpart={counterpart}
        relationship={relationship}
        profile={loaded.profile}
        thread={loaded.thread}
        meetings={loaded.meetings}
        readAt={loaded.readAt}
        diligence={loaded.diligence}
        brief={loaded.brief}
        basePath={`/relationships/company/${loaded.companyId}`}
        gateq={gateq === null ? null : recordGateqSlot(gateq)}
        decision={
          decision === null ? null : <DecisionRecord decision={decision} />
        }
        sideDetails={
          sideDetails === null || relationship === null ? null : (
            <RelationshipSideDetailsCard
              relationshipId={relationship.relationshipId}
              side="INVESTOR"
              read={sideDetails}
            />
          )
        }
        notes={
          notes === null || relationship === null ? null : (
            <RelationshipNotes
              relationshipId={relationship.relationshipId}
              side="INVESTOR"
              read={notes}
              now={loaded.readAt}
            />
          )
        }
        fitAndInterest={
          <FitAndInterest
            companyId={companyId}
            fit={fit}
            interest={
              own === null
                ? { kind: "UNAVAILABLE" }
                : { kind: "READ", value: own.interest }
            }
            meetings={loaded.meetingsRead ? loaded.meetings : undefined}
            now={loaded.meetingsRead ? loaded.readAt : undefined}
          />
        }
        pitchClaim={
          pitchTermsOf(fit).length === 0 ? null : (
            <PitchClaim terms={pitchTermsOf(fit)} />
          )
        }
        work={recordWorkSlot(work)}
        absentSentence={loaded.absentSentence}
        media={
          loaded.pitch === null ? null : <CompanyPitch company={loaded.pitch} />
        }
        actions={
          own === null || !mayExpress ? null : (
            <InvestorRelationshipActions
              companyId={loaded.companyId}
              companyName={counterpart}
              interest={own.interest}
            />
          )
        }
      />
    </>
  );
}
