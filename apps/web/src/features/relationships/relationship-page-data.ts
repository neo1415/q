import "server-only";

import {
  ApiProblemError,
  getCompanySideRelationshipRecord,
  getInvestorSideRelationshipRecord,
} from "@capital-q/api-client";
import type {
  ChatThreadDto,
  CompanyInterestStatusDto,
  DiligenceDto,
  IncomingInterestDto,
  MeetingDto,
  PitchSummaryDto,
  RelationshipBrief,
  RelationshipCommitmentsDto,
  RelationshipPassResponseDto,
  RelationshipStatusDto,
} from "@capital-q/contracts";

import { countryLabel, stageLabel } from "@/features/company/declared-labels";
import { investorTypeLabel } from "@/features/investors/investor-labels";
import { apiSession, resolveOwnContext } from "@/features/q/context";

import { absentSentence } from "./relationship-words";

/**
 * What a relationship's pages (overview and conversation) read, once, as
 * the person (founder design 2026-09-28). Since 5 Dec 2026 (mobile page
 * loaders, audit items 6 and 7) one read: the API's relationship record
 * from this side (`@capital-q/network/record`), which reads each fact
 * through its own authorised endpoint, exactly as this page used to. Here
 * the facts only become words: labels, locations, chips and sentences.
 */

export type CounterpartProfile = {
  readonly photoUrl: string | null;
  /**
   * The counterpart's cover, for the detail hero only, from the same read
   * as the photo (and under the same rule). Absent: none to show.
   */
  readonly coverUrl?: string | null | undefined;
  /**
   * Set when the counterpart is a company, so its avatar can fall back to
   * the gated company photo route. Absent: an investor organisation.
   */
  readonly companyId?: string | undefined;
  /** Set when the counterpart is an investor organisation: its photo route. */
  readonly investorOrganisationId?: string | undefined;
  readonly about: string | null;
  readonly location: string | null;
  readonly websiteUrl: string | null;
  readonly chips: readonly string[];
  /** Their own page in Capital Q, when this side has one to open. */
  readonly profileHref: string | null;
};

const NO_PROFILE: CounterpartProfile = {
  photoUrl: null,
  about: null,
  location: null,
  websiteUrl: null,
  chips: [],
  profileHref: null,
};

type Loaded<Extra> =
  | { readonly kind: "UNAVAILABLE"; readonly sentence: string }
  | ({
      readonly kind: "OK";
      readonly counterpart: string;
      readonly relationship: RelationshipStatusDto | null;
      readonly profile: CounterpartProfile;
      /** The first page of messages; null when not open or unreadable. */
      readonly thread: ChatThreadDto | null;
      /** The relationship's calls (booked, past, cancelled); [] if none or unread. */
      readonly meetings: readonly MeetingDto[];
      /** False: the calls could not be read; `meetings` is then unknown, not empty. */
      readonly meetingsRead: boolean;
      /** When this was read (request time), for past vs booked calls. */
      readonly readAt: number;
      /** The diligence area once diligence started; null before or unreadable. */
      readonly diligence: DiligenceDto | null;
      /**
       * The Relationship Brief (R1), the read Q answers from; null when
       * nothing is on record or the brief itself could not be read.
       */
      readonly brief: RelationshipBrief | null;
      /** Read for a PASSED record; null otherwise or unreadable. */
      readonly pass: RelationshipPassResponseDto | null;
      /** Read for an INVESTED record; null otherwise or unreadable. */
      readonly commitments: RelationshipCommitmentsDto | null;
      /** Said when nothing is on record that this side can see. */
      readonly absentSentence: string;
    } & Extra);

const COULD_NOT_LOAD =
  "This relationship couldn't load just now. Nothing has changed; try again in a moment.";

const notFound = (error: unknown) =>
  error instanceof ApiProblemError && error.status === 404;

/** The record's relationship parts, as the pages already took them. */
function partsOf(record: {
  readonly relationship: RelationshipStatusDto | null;
  readonly thread: ChatThreadDto | null;
  readonly meetings: readonly MeetingDto[] | null;
  readonly diligence: DiligenceDto | null;
  readonly brief: RelationshipBrief | null;
  readonly pass: RelationshipPassResponseDto | null;
  readonly commitments: RelationshipCommitmentsDto | null;
  readonly readAt: string;
}) {
  return {
    relationship: record.relationship,
    thread: record.thread,
    // A failed read is said as such (R1), never shown as "no calls".
    meetings: record.meetings ?? [],
    meetingsRead: record.meetings !== null,
    diligence: record.diligence,
    brief: record.brief,
    pass: record.pass,
    commitments: record.commitments,
    readAt: Date.parse(record.readAt),
  };
}

/** An investor organisation's relationship with one company. */
export async function loadInvestorSideRelationship(companyId: string): Promise<
  Loaded<{
    readonly companyId: string;
    readonly own: CompanyInterestStatusDto | null;
    /** The company's pitch, when the server lets this reader play it. */
    readonly pitch: {
      readonly companyId: string;
      readonly canonicalName: string;
      readonly shortDescription: string | null;
      readonly currentStageCode: string | null;
      readonly headquartersCountry: string | null;
      readonly pitch: PitchSummaryDto;
    } | null;
  }>
> {
  const [context, session] = await Promise.all([
    resolveOwnContext(),
    apiSession(),
  ]);
  if (context.kind !== "INVESTOR" || session === null) {
    return {
      kind: "UNAVAILABLE",
      sentence:
        "Relationships with companies belong to an investor organisation. This one is not yours to see.",
    };
  }
  let record;
  try {
    record = await getInvestorSideRelationshipRecord(session, companyId);
  } catch (error: unknown) {
    return {
      kind: "UNAVAILABLE",
      sentence: notFound(error)
        ? "This company isn't available to you. It may not be discoverable, or it may no longer exist."
        : COULD_NOT_LOAD,
    };
  }
  const { company } = record;
  const location = [
    company.headquartersCity,
    countryLabel(company.headquartersCountry),
  ]
    .filter((part): part is string => part !== null && part.length > 0)
    .join(", ");
  return {
    kind: "OK",
    companyId: company.companyId,
    counterpart: company.canonicalName,
    own: record.interest,
    // The same playable pitch the company page lists (live 2026-10-02: a
    // connected investor saw none here; 2026-10-03: one was offered here
    // that playback then refused).
    pitch:
      record.pitch === null
        ? null
        : {
            companyId: company.companyId,
            canonicalName: company.canonicalName,
            shortDescription: company.shortDescription,
            currentStageCode: company.currentStageCode,
            headquartersCountry: company.headquartersCountry,
            pitch: record.pitch,
          },
    ...partsOf(record),
    profile: {
      ...NO_PROFILE,
      // The profile read's own card-scoped images; nothing new is asked.
      photoUrl: record.photoUrl,
      coverUrl: record.coverUrl,
      companyId: company.companyId,
      about: company.shortDescription ?? company.primaryDescription,
      location: location.length === 0 ? null : location,
      websiteUrl: company.websiteUrl,
      chips: [stageLabel(company.currentStageCode)].filter(
        (chip): chip is string => chip !== null,
      ),
    },
    absentSentence: absentSentence(
      record.relationshipRead,
      "organisation",
      company.canonicalName,
    ),
  };
}

/** A company's relationship with one investor organisation. */
export async function loadCompanySideRelationship(
  investorOrganisationId: string,
): Promise<
  Loaded<{
    /** The pending interest this company may answer, if any. */
    readonly pending: IncomingInterestDto | null;
  }>
> {
  const [context, session] = await Promise.all([
    resolveOwnContext(),
    apiSession(),
  ]);
  if (context.kind !== "FOUNDER" || session === null) {
    return {
      kind: "UNAVAILABLE",
      sentence:
        "Relationships with investors belong to a company. This one is not yours to see.",
    };
  }
  let record;
  try {
    record = await getCompanySideRelationshipRecord(session, {
      investorOrganisationId,
      companyId: context.companyId,
    });
  } catch (error: unknown) {
    return {
      kind: "UNAVAILABLE",
      sentence: notFound(error)
        ? "Nothing is on record between your company and this investor."
        : COULD_NOT_LOAD,
    };
  }
  const investor = record.investor;
  return {
    kind: "OK",
    counterpart: record.counterpartName,
    pending: record.pending,
    ...partsOf(record),
    profile:
      investor === null
        ? { ...NO_PROFILE, investorOrganisationId }
        : {
            investorOrganisationId,
            photoUrl: investor.photoUrl,
            coverUrl: investor.coverUrl,
            about: investor.publicDescription,
            location: countryLabel(investor.hqCountry),
            websiteUrl: investor.websiteUrl,
            chips: [investorTypeLabel(investor.investorType)],
            profileHref: `/investors/${investorOrganisationId}`,
          },
    // Loaded with nothing on record is not a failure (break-it sweep
    // 2026-10-03: a founder opening an investor they had never met read
    // "couldn't load just now").
    absentSentence: absentSentence(
      record.relationshipRead,
      "company",
      record.counterpartName,
    ),
  };
}
