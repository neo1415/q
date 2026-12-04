import type { Metadata } from "next";

import { QPageSubject } from "@/features/q/q-subject";
import { CompanyRelationshipActions } from "@/features/relationships/relationship-actions";
import {
  RelationshipDetail,
  RelationshipUnavailable,
} from "@/features/relationships/relationship-detail";
import { DecisionRecord } from "@/features/relationships/decision-record";
import { RelationshipNotes } from "@/features/relationships/relationship-notes";
import { RelationshipSideDetailsCard } from "@/features/relationships/relationship-side-details";
import { loadCompanySideRelationship } from "@/features/relationships/relationship-page-data";
import {
  recordGateqRead,
  recordDecision,
  recordNotesRead,
  recordSideDetailsRead,
  recordWorkRead,
} from "@/features/relationships/record-workspace-data";
import {
  recordGateqSlot,
  recordWorkSlot,
} from "@/features/relationships/record-workspace-sections";
import { serverUiLanguage } from "@/features/i18n/server";
import { serverT } from "@/features/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await serverT();
  return { title: t("Relationship") };
}
export const dynamic = "force-dynamic";

/**
 * A company's relationship with one investor organisation (CQ-WEB-030).
 *
 * The company is the person's own, resolved on the server. The investor
 * is known to the company only through the relationship itself (their
 * interest, or a request the founder sent) and as Discover shows them, so
 * a relationship this side cannot see (a private discovery) has no name
 * here and the page says nothing is on record. The fold is the company's
 * (CQ-NET-012); the one action is answering a pending interest, through
 * the same server-confirmed control the inbox uses.
 */
export default async function CompanyRelationshipPage({
  params,
}: {
  readonly params: Promise<{ readonly investorOrganisationId: string }>;
}) {
  // The language for the server components below (serverTNow).
  await serverUiLanguage();

  const { investorOrganisationId } = await params;
  const [loaded, work] = await Promise.all([
    loadCompanySideRelationship(investorOrganisationId),
    recordWorkRead(investorOrganisationId),
  ]);
  if (loaded.kind === "UNAVAILABLE") {
    return <RelationshipUnavailable sentence={loaded.sentence} />;
  }
  // GateQ applications on this relationship, by its canonical id (lane G).
  // GateQ and this side's private notes: their own reads, side by side.
  // The decision's facts came with the record (no read of its own).
  const decision = recordDecision(loaded, "COMPANY");
  const [gateq, notes, sideDetails] =
    loaded.relationship === null
      ? [null, null, null]
      : await Promise.all([
          recordGateqRead(loaded.relationship.relationshipId),
          recordNotesRead(loaded.relationship.relationshipId),
          recordSideDetailsRead(loaded.relationship.relationshipId),
        ]);
  const { relationship, pending, counterpart } = loaded;

  // The relationship itself is Q's subject here, not the investor
  // organisation: the Q API resolves it for its two parties only and
  // answers from the company's own fold, so nothing about the investor
  // that is not shared with the company reaches Q through this page.
  return (
    <>
      {relationship === null ? null : (
        <QPageSubject
          subject={{
            kind: "RELATIONSHIP",
            relationshipId: relationship.relationshipId,
            label: counterpart,
            scope: "relationship_shared",
          }}
        />
      )}
      <RelationshipDetail
        side="COMPANY"
        askQ={relationship !== null}
        counterpart={counterpart}
        relationship={relationship}
        profile={loaded.profile}
        thread={loaded.thread}
        meetings={loaded.meetings}
        readAt={loaded.readAt}
        diligence={loaded.diligence}
        brief={loaded.brief}
        basePath={`/relationships/investor/${investorOrganisationId}`}
        gateq={gateq === null ? null : recordGateqSlot(gateq)}
        decision={
          decision === null ? null : <DecisionRecord decision={decision} />
        }
        sideDetails={
          sideDetails === null || relationship === null ? null : (
            <RelationshipSideDetailsCard
              relationshipId={relationship.relationshipId}
              side="COMPANY"
              read={sideDetails}
            />
          )
        }
        notes={
          notes === null || relationship === null ? null : (
            <RelationshipNotes
              relationshipId={relationship.relationshipId}
              side="COMPANY"
              read={notes}
              now={loaded.readAt}
            />
          )
        }
        work={recordWorkSlot(work)}
        absentSentence={loaded.absentSentence}
        actions={
          pending !== null && relationship?.nextStep === "ANSWER_INTEREST" ? (
            <CompanyRelationshipActions interest={pending} />
          ) : null
        }
      />
    </>
  );
}
