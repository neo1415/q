import {
  FIT_COMPARE_MAX,
  type AssumptionBoardDto,
  type CapitalLedgerDtoSchema,
  type ChatThreadDtoSchema,
  type CompanyDeckViewSchema,
  type CompanyProfileDtoSchema,
  type DataRoomViewSchema,
  type DiscoveredInvestorProfileDto,
  type DiscoveryInvestorSlateDtoSchema,
  type DocumentAccessDto,
  type FitComparisonDto,
  type GateqInboxDetailDtoSchema,
  type GateqInboxDtoSchema,
  type GatewayDtoSchema,
  type InvestorGateFitListDtoSchema,
  type QRoomCardView,
  type QRoomObject,
  type QWorkDetailDtoSchema,
  type ReadinessBlueprintDto,
  type ReadinessDto,
  type RelationshipStatusResponseDtoSchema,
  type RequestInboxDto,
  type ThesisReadingDto,
} from "@capital-q/contracts";
import type { z } from "zod";

import type { ArrivalOwnContext } from "../arrival/own-context.js";
import {
  ACCESS_CARD_DOCUMENTS,
  accessCard,
  requestsCard,
} from "./document-cards.js";
import {
  blueprintCard,
  blueprintNotOnPlanCard,
  looksForCard,
} from "./plan-investor-cards.js";
import {
  assumptionsCard,
  comparisonCard,
  investorFitCard,
  thesisCard,
} from "./promise-cards.js";

/**
 * Q room R4: a card's content, read as the person (moved from the web's
 * room-actions, mobile phase 3). The model chose only the kind and the
 * record id; every read here is a page's own public read under the
 * person's verified token, injected by the caller, so a card shows exactly
 * what that page would and nothing for a record the person may not open.
 *
 * Null: the card is not theirs to see here (or there is nothing to show).
 * A read that fails throws, and the caller answers it as not available;
 * nothing is turned into an empty card. `href` is null on every card that
 * leads to the record's own page (the client maps it from the kind and
 * the id); a card that leads elsewhere carries its path.
 */

type Infer<T extends z.ZodType> = z.infer<T>;

/** The founder's plan, as the plan-gated Blueprint route answered. */
export type RoomBlueprintLoad =
  | { readonly kind: "READY"; readonly blueprint: ReadinessBlueprintDto }
  | { readonly kind: "NOT_ON_PLAN" }
  | { readonly kind: "UNAVAILABLE" };

export type GateqInboxBox = "INBOX" | "ARCHIVED";

/** Each read is the named page's own route, under the person's token. */
export type RoomCardReads = {
  readonly context: () => Promise<ArrivalOwnContext>;
  readonly readiness: () => Promise<ReadinessDto>;
  readonly assumptions: (companyId: string) => Promise<AssumptionBoardDto>;
  readonly thesis: () => Promise<ThesisReadingDto>;
  readonly savedCompanyIds: () => Promise<readonly string[]>;
  readonly fitCompare: (
    companyIds: readonly string[],
  ) => Promise<FitComparisonDto>;
  readonly requestInbox: (companyId: string) => Promise<RequestInboxDto>;
  readonly dataRoom: (
    companyId: string,
  ) => Promise<Infer<typeof DataRoomViewSchema>>;
  readonly documentAccess: (documentId: string) => Promise<DocumentAccessDto>;
  readonly blueprint: (
    companyId: string,
    horizonMonths: 3 | 6 | 12,
  ) => Promise<RoomBlueprintLoad>;
  readonly discoveredInvestor: (
    investorOrganisationId: string,
  ) => Promise<DiscoveredInvestorProfileDto>;
  readonly investorGates: (
    investorOrganisationIds: readonly string[],
  ) => Promise<Infer<typeof InvestorGateFitListDtoSchema>>;
  readonly investorSlate: () => Promise<
    Infer<typeof DiscoveryInvestorSlateDtoSchema>
  >;
  readonly companyProfile: (
    companyId: string,
  ) => Promise<Infer<typeof CompanyProfileDtoSchema>>;
  readonly companyDeck: (
    companyId: string,
  ) => Promise<Infer<typeof CompanyDeckViewSchema>>;
  readonly relationshipWithCompany: (
    companyId: string,
  ) => Promise<Infer<typeof RelationshipStatusResponseDtoSchema>>;
  readonly relationshipWithInvestor: (
    investorOrganisationId: string,
  ) => Promise<Infer<typeof RelationshipStatusResponseDtoSchema>>;
  readonly chatThread: (
    relationshipId: string,
  ) => Promise<Infer<typeof ChatThreadDtoSchema>>;
  readonly work: (
    delegationId: string,
  ) => Promise<Infer<typeof QWorkDetailDtoSchema>>;
  readonly capitalLedger: (
    companyId: string,
  ) => Promise<Infer<typeof CapitalLedgerDtoSchema>>;
  readonly gateways: (investorOrganisationId: string) => Promise<{
    readonly gateways: readonly Infer<typeof GatewayDtoSchema>[];
  }>;
  readonly gateqInbox: (
    gatewayId: string,
    box: GateqInboxBox,
  ) => Promise<Infer<typeof GateqInboxDtoSchema>>;
  readonly gateqInboxItem: (
    gatewayId: string,
    applicationId: string,
  ) => Promise<Infer<typeof GateqInboxDetailDtoSchema>>;
};

export type RoomCardRequest = {
  readonly object: QRoomObject;
  readonly id: string;
  /** The record's name as its own service gave it. */
  readonly title: string;
};

export const ROOM_CARD_ITEMS_MAX = 8;
const ITEMS_MAX = ROOM_CARD_ITEMS_MAX;
/** The founder's plan horizon a card shows (the Capital tab's default). */
const BLUEPRINT_HORIZON = 6;

const money = (value: { amount: string; currency: string } | null) =>
  value === null ? null : `${value.currency} ${value.amount}`;

const sameId = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export async function readRoomCard(
  reads: RoomCardReads,
  intent: RoomCardRequest,
): Promise<QRoomCardView | null> {
  const id = intent.id;
  const href = null;
  switch (intent.object) {
    // Q room W5: the deck surface reads its own document (deck-actions).
    case "Q_DOCUMENT":
      return null;
    // Q.03/Q.04/Q.01: the founder's own readiness, plan and questions,
    // read through the same route as Capital and Home (founder-private).
    case "READINESS":
    case "ACTION_PLAN":
    case "FOLLOW_UPS": {
      const readiness = await reads.readiness();
      if (!sameId(readiness.companyId, id)) return null;
      if (intent.object === "READINESS") {
        const words = {
          STRONG: "Strong",
          DEVELOPING: "Developing",
          GAP: "Gap",
          UNKNOWN: "Not shared yet",
        } as const;
        return {
          heading: "What could stop your raise",
          lead:
            readiness.blockers.length === 0
              ? "Nothing investors at your stage usually ask for first is missing."
              : null,
          facts: readiness.pillars.map((pillar) => ({
            label: pillar.label,
            value: words[pillar.status],
          })),
          items: readiness.blockers.map((blocker) => ({
            id: blocker.id,
            title: blocker.title,
            meta: blocker.why,
          })),
          more: 0,
          href,
          open: "Open readiness",
        };
      }
      if (intent.object === "ACTION_PLAN") {
        const open = readiness.actions.filter(
          (action) => action.state === "OPEN",
        );
        return {
          heading: "Your action plan",
          lead: null,
          facts: [
            { label: "To do", value: String(open.length) },
            {
              label: "Done",
              value: String(readiness.actions.length - open.length),
            },
          ],
          items: open.slice(0, ITEMS_MAX).map((action) => ({
            id: action.key,
            title: action.title,
            meta: `${action.ownerLabel} · ${action.why}`,
          })),
          more: Math.max(0, open.length - ITEMS_MAX),
          href,
          open: "Open the plan",
        };
      }
      const waiting = readiness.followUps.filter((item) => item.answerable);
      return {
        heading: "Q still wants to know",
        lead:
          waiting.length === 0 ? "Q has nothing left to ask right now." : null,
        facts: [],
        items: waiting.slice(0, ITEMS_MAX).map((item) => ({
          id: item.questionId,
          title: item.question,
          meta:
            item.quickAnswers.length === 0
              ? null
              : item.quickAnswers.join(" · "),
        })),
        more: Math.max(0, waiting.length - ITEMS_MAX),
        href,
        open: "Answer on Home",
      };
    }
    // Investor promises (2026-10-07): each read is the page's own route
    // under the person's session; the API decides what they may see.
    case "ASSUMPTIONS":
    case "EVIDENCE_BOARD":
      return assumptionsCard(await reads.assumptions(id), intent.object, href);
    case "THESIS":
      return thesisCard(await reads.thesis(), href);
    case "SAVED_COMPARISON": {
      const saved = await reads.savedCompanyIds();
      const ids = saved.slice(0, FIT_COMPARE_MAX);
      if (ids.length < 2) {
        return {
          heading: "Your saved companies, side by side",
          lead: "Save at least two companies to compare them.",
          facts: [],
          items: [],
          more: 0,
          href,
          open: "Open Saved",
        };
      }
      return comparisonCard(await reads.fitCompare(ids), href);
    }
    // Founder documents (2026-10-08): their own company only.
    case "INVESTOR_REQUESTS":
    case "DOCUMENT_ACCESS": {
      const own = await reads.context();
      if (own.kind !== "FOUNDER" || !sameId(own.companyId, id)) return null;
      if (intent.object === "INVESTOR_REQUESTS") {
        return requestsCard(await reads.requestInbox(own.companyId), href);
      }
      const room = await reads.dataRoom(own.companyId);
      if (room.viewer !== "OWNER") return null;
      const listed = room.documents.slice(0, ACCESS_CARD_DOCUMENTS);
      const access = await Promise.all(
        listed.map((document) =>
          reads.documentAccess(document.documentId).catch(() => null),
        ),
      );
      return accessCard(
        room,
        access.filter((entry) => entry !== null),
        href,
      );
    }
    // Q.04: the founder's own plan; the id must be their own company.
    case "READINESS_BLUEPRINT": {
      const own = await reads.context();
      if (own.kind !== "FOUNDER" || !sameId(own.companyId, id)) return null;
      const load = await reads.blueprint(own.companyId, BLUEPRINT_HORIZON);
      if (load.kind === "NOT_ON_PLAN") return blueprintNotOnPlanCard(href);
      return load.kind === "READY" ? blueprintCard(load.blueprint, href) : null;
    }
    // Q.05: one investor as a founder may see them (the page's own 404
    // decides), with their published gate; founders only.
    case "INVESTOR_LOOKS_FOR": {
      const own = await reads.context();
      if (own.kind !== "FOUNDER") return null;
      const investor = await reads.discoveredInvestor(id);
      const gates = await reads
        .investorGates([id])
        .catch(() => ({ items: [] }));
      const gate =
        gates.items.find((item) => sameId(item.investorOrganisationId, id)) ??
        null;
      return looksForCard(investor, gate, href);
    }
    case "INVESTOR_FIT": {
      const slate = await reads.investorSlate();
      const top = slate.items.slice(0, ITEMS_MAX);
      const gates =
        top.length === 0
          ? []
          : (
              await reads
                .investorGates(top.map((item) => item.investorOrganisationId))
                .catch(() => ({ items: [] }))
            ).items;
      return investorFitCard(top, gates, href);
    }
    case "COMPANY_PROFILE": {
      const profile = await reads.companyProfile(id);
      const overview = profile.overview;
      return {
        heading: profile.canonicalName,
        lead:
          profile.shortDescription ??
          overview?.primaryDescription?.slice(0, 280) ??
          null,
        facts: [
          ...(profile.currentStageCode === null
            ? []
            : [
                {
                  label: "Stage",
                  value: profile.currentStageCode.replace(/_/g, " "),
                },
              ]),
          ...(profile.headquartersCountry === null
            ? []
            : [
                {
                  label: "Based in",
                  value: [profile.headquartersCity, profile.headquartersCountry]
                    .filter((part) => part !== null)
                    .join(", "),
                },
              ]),
          ...(overview?.raise == null
            ? []
            : [{ label: "Raising", value: money(overview.raise) ?? "" }]),
          ...(overview === null
            ? []
            : [
                {
                  label: "Verified",
                  value: overview.organisationVerified ? "Yes" : "Not yet",
                },
              ]),
        ],
        items: [],
        more: 0,
        href,
        open: "Open the profile",
      };
    }
    case "DATA_ROOM": {
      const room = await reads.dataRoom(id);
      const documents = room.documents.map((document) => ({
        id: document.documentId,
        title: document.title,
        meta:
          room.viewer === "INVESTOR" && "access" in document
            ? document.access === "OPEN"
              ? "Open to you"
              : document.access === "REQUESTED"
                ? "Requested"
                : "On request"
            : null,
      }));
      return {
        heading: `${intent.title} · Data room`,
        lead:
          documents.length === 0
            ? "No documents are shared here yet."
            : `${String(documents.length)} document${documents.length === 1 ? "" : "s"}${room.viewer === "INVESTOR" ? " you can see" : ""}.`,
        facts: [],
        items: documents.slice(0, ITEMS_MAX),
        more: Math.max(0, documents.length - ITEMS_MAX),
        href,
        open: "Open the data room",
      };
    }
    case "PITCH_DECK": {
      const deck = await reads.companyDeck(id);
      if (deck.deck === null) {
        return {
          heading: `${intent.title} · Pitch deck`,
          lead: "No pitch deck is shared here yet.",
          facts: [],
          items: [],
          more: 0,
          href,
          open: "Open the pitch deck",
        };
      }
      const sections = (deck.extraction?.sections ?? []).filter(
        (section) => section.status === "PRESENT" && section.summary !== null,
      );
      return {
        heading: `${intent.title} · ${deck.deck.title}`,
        lead:
          deck.deck.pageCount === null
            ? null
            : `${String(deck.deck.pageCount)} pages, version ${String(deck.deck.versionNumber)}.`,
        facts: [],
        items: sections.slice(0, ITEMS_MAX).map((section) => ({
          id: section.section,
          title: section.section.toLowerCase().replace(/_/g, " "),
          meta: section.summary?.slice(0, 140) ?? null,
        })),
        more: Math.max(0, sections.length - ITEMS_MAX),
        href,
        open: "Open the pitch deck",
      };
    }
    case "CHAT_WITH_COMPANY":
    case "CHAT_WITH_INVESTOR": {
      const standing =
        intent.object === "CHAT_WITH_COMPANY"
          ? await reads.relationshipWithCompany(id)
          : await reads.relationshipWithInvestor(id);
      const relationshipId = standing.relationship?.relationshipId;
      if (relationshipId === undefined) return null;
      const thread = await reads.chatThread(relationshipId);
      const messages = thread.messages.filter((message) => !message.unsent);
      return {
        heading: `Chat with ${intent.title}`,
        lead:
          messages.length === 0
            ? "No messages yet."
            : thread.unread > 0
              ? `${String(thread.unread)} unread.`
              : null,
        facts: [],
        items: messages.slice(-ITEMS_MAX).map((message) => ({
          id: message.messageId,
          title: `${message.mine ? "You" : message.senderName}: ${
            message.kind === "TEXT"
              ? (message.body ?? "").slice(0, 200)
              : message.kind === "ATTACHMENT"
                ? "sent a file"
                : "sent a voice note"
          }`,
          meta: null,
        })),
        more: 0,
        href,
        open: "Open the chat",
      };
    }
    case "WORK_PLAN": {
      const detail = await reads.work(id);
      const lanes = detail.work.lanes;
      return {
        heading: detail.work.goal ?? intent.title,
        lead: detail.work.summary,
        facts: [
          {
            label: "Status",
            value: detail.work.status.toLowerCase().replace(/_/g, " "),
          },
        ],
        items: lanes.slice(0, ITEMS_MAX).map((lane) => ({
          id: lane.id,
          title: lane.counterpartName,
          meta: [lane.stage.toLowerCase().replace(/_/g, " "), lane.lastStep]
            .filter((part) => part !== null && part.length > 0)
            .join(" · "),
        })),
        more: Math.max(0, lanes.length - ITEMS_MAX),
        href,
        open: "Open the work",
      };
    }
    case "CAPITAL_ROUND": {
      const context = await reads.context();
      if (context.kind !== "FOUNDER") return null;
      const ledger = await reads.capitalLedger(context.companyId);
      const round = ledger.rounds.find((one) => one.id === id);
      if (round === undefined) return null;
      return {
        heading: `${round.name} round`,
        lead: round.isCurrent ? "Your current round." : null,
        facts: [
          { label: "Target", value: money(round.target) ?? "" },
          {
            label: "Raised",
            value: `${round.target.currency} ${round.sums.raised}`,
          },
          {
            label: "Confirmed",
            value: `${round.target.currency} ${round.sums.confirmed}`,
          },
          {
            label: "Pledged",
            value: `${round.target.currency} ${round.sums.pledged}`,
          },
          {
            label: "Status",
            value: round.status.toLowerCase().replace(/_/g, " "),
          },
        ],
        items: [],
        more: 0,
        href,
        open: "Open Capital",
      };
    }
    case "GATEQ_APPLICATION": {
      const context = await reads.context();
      if (context.kind !== "INVESTOR") return null;
      const gateways = await reads.gateways(context.investorOrganisationId);
      const gateway = gateways.gateways.find(
        (item) => item.status === "ACTIVE",
      );
      if (gateway === undefined) return null;
      // The inbox lists it for this person first; its detail is then read.
      const inbox = await reads.gateqInbox(gateway.id, "INBOX");
      if (!inbox.items.some((item) => item.applicationId === id)) {
        const archived = await reads.gateqInbox(gateway.id, "ARCHIVED");
        if (!archived.items.some((item) => item.applicationId === id)) {
          return null;
        }
      }
      const detail = await reads.gateqInboxItem(gateway.id, id);
      const item = detail.item;
      return {
        heading: item.companyName,
        lead: item.oneLiner,
        facts: [
          ...(item.stage === null
            ? []
            : [{ label: "Stage", value: item.stage }]),
          ...(item.sector === null
            ? []
            : [{ label: "Sector", value: item.sector }]),
          ...(item.country === null
            ? []
            : [{ label: "Country", value: item.country }]),
          { label: "Fit", value: item.fit.toLowerCase() },
          {
            label: "Rules met",
            value: `${String(item.rules.met)} of ${String(item.rules.total)}`,
          },
          ...(item.daysLeft === null
            ? []
            : [
                {
                  label: "Reply",
                  value:
                    item.daysLeft < 0
                      ? `${String(-item.daysLeft)} days overdue`
                      : `due in ${String(item.daysLeft)} days`,
                },
              ]),
        ],
        items: [],
        more: 0,
        href,
        open: "Open the application",
      };
    }
    case "SOURCES":
      return null;
  }
}
