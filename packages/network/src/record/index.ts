import {
  isMatchedRelationshipState,
  type ChatThreadDto,
  type CompanyInterestStatusDto,
  type CompanyNetworkPreview,
  type CompanySideRelationshipRecord,
  type DiligenceDto,
  type IncomingInterestDto,
  type InvestorSideRelationshipRecord,
  type MeetingDto,
  type PitchSummaryDto,
  type RelationshipBrief,
  type RelationshipCommitmentsDto,
  type RelationshipPassResponseDto,
  type RelationshipStatusDto,
  type RelationshipSummaryDto,
} from "@capital-q/contracts";

/**
 * One relationship's record, as one side sees it (moved from the web's
 * relationship-page-data.ts and record-workspace-data.ts, 5 Dec 2026, so a
 * phone and the web read one composition). Every part is read as the
 * asking person through the read that owns it, and each owner's
 * authorization runs there, never here: this module only decides which
 * reads a relationship's state calls for, in two batched rounds, and keeps
 * a part that cannot be read null (unknown), never a made-up value.
 *
 * The record is the canonical row for (company, investor) as the actor's
 * own side resolves it. A refusal of the reads that establish the side (the
 * counterpart, the per-party fold, the company's own lists) is
 * RelationshipRecordNotFoundError: one answer for "not yours" and "none".
 *
 * Pure apart from the reads: types from the contracts only.
 */

/** The record does not exist for this caller (or is not theirs to see). */
export class RelationshipRecordNotFoundError extends Error {
  constructor() {
    super("RELATIONSHIP_RECORD_NOT_FOUND");
    this.name = "RelationshipRecordNotFoundError";
  }
}

/** Nothing could establish the counterpart, because a read failed. */
export class RelationshipRecordUnreadError extends Error {
  constructor() {
    super("RELATIONSHIP_RECORD_UNREAD");
    this.name = "RelationshipRecordUnreadError";
  }
}

/** The relationship's own reads, by its canonical id, as the asking person. */
export type RelationshipRecordPartReads = {
  readonly thread: (relationshipId: string) => Promise<ChatThreadDto>;
  readonly meetings: (relationshipId: string) => Promise<readonly MeetingDto[]>;
  readonly diligence: (relationshipId: string) => Promise<DiligenceDto>;
  readonly brief: (relationshipId: string) => Promise<RelationshipBrief>;
  readonly pass: (
    relationshipId: string,
  ) => Promise<RelationshipPassResponseDto>;
  readonly commitments: (
    relationshipId: string,
  ) => Promise<RelationshipCommitmentsDto>;
  /** True when a read's failure was its owner's refusal (not an outage). */
  readonly refused: (error: unknown) => boolean;
};

type Settled<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly refused: boolean };

const settle = <T>(
  read: Promise<T>,
  refused: (error: unknown) => boolean,
): Promise<Settled<T>> =>
  read.then(
    (value): Settled<T> => ({ ok: true, value }),
    (error: unknown): Settled<T> => ({ ok: false, refused: refused(error) }),
  );

const valueOf = <T>(settled: Settled<T>): T | null =>
  settled.ok ? settled.value : null;

type RecordParts = Pick<
  InvestorSideRelationshipRecord,
  "thread" | "meetings" | "diligence" | "brief" | "pass" | "commitments"
>;

/**
 * What the relationship's state calls for, in one parallel round: the
 * thread and calls only once matched, diligence only once it started, the
 * pass or the commitments only for that decision.
 */
async function partsOf(
  reads: RelationshipRecordPartReads,
  relationship: RelationshipStatusDto | null,
): Promise<RecordParts> {
  if (relationship === null) {
    return {
      thread: null,
      meetings: [],
      diligence: null,
      brief: null,
      pass: null,
      commitments: null,
    };
  }
  const id = relationship.relationshipId;
  const matched = isMatchedRelationshipState(relationship.state);
  const inDiligence = relationship.milestones.some(
    (milestone) => milestone.state === "IN_DILIGENCE",
  );
  const unknown = () => null;
  const [thread, meetings, diligence, brief, pass, commitments] =
    await Promise.all([
      matched ? reads.thread(id).catch(unknown) : null,
      // A failed read is unknown (null), never "no calls".
      matched
        ? reads
            .meetings(id)
            .then((items) => [...items])
            .catch(unknown)
        : [],
      inDiligence ? reads.diligence(id).catch(unknown) : null,
      reads.brief(id).catch(unknown),
      relationship.state === "PASSED" ? reads.pass(id).catch(unknown) : null,
      relationship.state === "INVESTED"
        ? reads.commitments(id).catch(unknown)
        : null,
    ]);
  return { thread, meetings, diligence, brief, pass, commitments };
}

/** The company profile's parts this record uses (images and videos). */
export type RecordCompanyProfileRead = {
  readonly photoUrl: string | null;
  readonly coverUrl?: string | null | undefined;
  readonly videos: readonly PitchSummaryDto[];
};

export type InvestorSideRecordReads = RelationshipRecordPartReads & {
  /** The company as the network shows it to this investor. */
  readonly companyPreview: () => Promise<CompanyNetworkPreview>;
  /** The per-party fold for the actor's own organisation and this company. */
  readonly relationship: () => Promise<RelationshipStatusDto | null>;
  readonly ownInterest: () => Promise<CompanyInterestStatusDto>;
  /** Its videos are already the player's own rule: what playback admits. */
  readonly companyProfile: () => Promise<RecordCompanyProfileRead>;
};

/** An investor organisation's record with one company. */
export async function readInvestorSideRecord(
  reads: InvestorSideRecordReads,
  input: { readonly companyId: string; readonly now: Date },
): Promise<InvestorSideRelationshipRecord> {
  const refused = reads.refused;
  const [preview, status, interest, profile] = await Promise.all([
    settle(reads.companyPreview(), refused),
    settle(reads.relationship(), refused),
    settle(reads.ownInterest(), refused),
    settle(reads.companyProfile(), refused),
  ]);
  // Not visible to them, or they are no investor side: the same as none.
  if (!preview.ok) {
    if (preview.refused) throw new RelationshipRecordNotFoundError();
    throw new RelationshipRecordUnreadError();
  }
  if (!status.ok && status.refused) throw new RelationshipRecordNotFoundError();
  const found = valueOf(status);
  const relationship =
    found !== null && found.companyId === input.companyId ? found : null;
  const shown = valueOf(profile);
  const { pitch: _pitch, morePitches: _more, ...company } = preview.value;
  return {
    side: "INVESTOR",
    company,
    interest: valueOf(interest),
    photoUrl: shown?.photoUrl ?? null,
    coverUrl: shown?.coverUrl ?? null,
    pitch: shown?.videos[0] ?? null,
    relationship,
    relationshipRead: status.ok,
    ...(await partsOf(reads, relationship)),
    readAt: input.now.toISOString(),
  };
}

/** The investor as Discover shows them; the fields this record carries. */
export type RecordDiscoveredInvestorRead = {
  readonly displayName: string;
  readonly investorType: string;
  readonly websiteUrl: string | null;
  readonly hqCountry: string | null;
  readonly publicDescription: string | null;
  readonly photoUrl?: string | null | undefined;
  readonly coverUrl?: string | null | undefined;
};

export type CompanySideRecordReads = RelationshipRecordPartReads & {
  /** The company's own inbox (its own members only). */
  readonly incomingInterest: () => Promise<readonly IncomingInterestDto[]>;
  /** The per-party fold for the actor's own company and this investor. */
  readonly relationship: () => Promise<RelationshipStatusDto | null>;
  /** The company's own relationship list (a request the founder sent). */
  readonly ownRelationships: () => Promise<readonly RelationshipSummaryDto[]>;
  /** Through Discover: nothing when Discover would show nothing. */
  readonly discoveredInvestor: () => Promise<RecordDiscoveredInvestorRead>;
};

/** A founder's own company's record with one investor organisation. */
export async function readCompanySideRecord(
  reads: CompanySideRecordReads,
  input: {
    readonly companyId: string;
    readonly investorOrganisationId: string;
    readonly now: Date;
  },
): Promise<CompanySideRelationshipRecord> {
  const refused = reads.refused;
  const [incoming, status, listed, investor] = await Promise.all([
    settle(reads.incomingInterest(), refused),
    settle(reads.relationship(), refused),
    settle(reads.ownRelationships(), refused),
    settle(reads.discoveredInvestor(), refused),
  ]);
  // The company is not theirs, or they are no company side.
  if (
    (!incoming.ok && incoming.refused) ||
    (!status.ok && status.refused) ||
    (!listed.ok && listed.refused)
  ) {
    throw new RelationshipRecordNotFoundError();
  }
  // Newest first: after a decline an organisation may express interest
  // again, and the pending one is the one to answer.
  const fromThisInvestor = (valueOf(incoming) ?? [])
    .filter(
      (item) => item.investorOrganisationId === input.investorOrganisationId,
    )
    .toSorted((a, b) => b.expressedAt.localeCompare(a.expressedAt));
  const shown = valueOf(investor);
  // The name the company may know them by: from their interest, from the
  // company's own list (ADR 0023), or as Discover shows them. Never guessed.
  const counterpartName =
    fromThisInvestor[0]?.investorName ??
    valueOf(listed)?.find(
      (item) => item.counterpart.id === input.investorOrganisationId,
    )?.counterpart.name ??
    shown?.displayName;
  if (counterpartName === undefined) {
    if (!incoming.ok || !status.ok) throw new RelationshipRecordUnreadError();
    throw new RelationshipRecordNotFoundError();
  }
  const found = valueOf(status);
  const relationship =
    found !== null &&
    found.companyId === input.companyId &&
    found.investorOrganisationId === input.investorOrganisationId
      ? found
      : null;
  return {
    side: "COMPANY",
    investorOrganisationId: input.investorOrganisationId,
    counterpartName,
    pending:
      fromThisInvestor.find((item) => item.response === "PENDING") ?? null,
    investor:
      shown === null
        ? null
        : {
            displayName: shown.displayName,
            investorType: shown.investorType,
            websiteUrl: shown.websiteUrl,
            hqCountry: shown.hqCountry,
            publicDescription: shown.publicDescription,
            photoUrl: shown.photoUrl ?? null,
            coverUrl: shown.coverUrl ?? null,
          },
    relationship,
    relationshipRead: status.ok,
    ...(await partsOf(reads, relationship)),
    readAt: input.now.toISOString(),
  };
}
