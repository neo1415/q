import {
  bindOffer,
  offerStanding,
  MESSAGE_TO_COMPANY_TOOLS,
  type OfferBinding,
  UNCERTAINTY_VEHICLES,
} from "@capital-q/model-gateway/q";
import { ANALYST_OFFER_DOCUMENT, ModelOfferV35Schema } from "@capital-q/q-core";
import { type QRecordedOffer } from "@capital-q/q-runtime";
import { type QCapability } from "@capital-q/q-tools";

/**
 * C3 (acceptance matrix row C3, "the company specialist's answers"): the
 * company specialist calls no tools, yet its prose closed with offers
 * ("Want me to draft a follow-up to Savanna?") that nothing recorded, so a
 * yes could not run them (offerTakenUnrecorded). Its answer now records
 * its one offer the way the analyst's does (COMPANY_ANALYST v30 `offer`,
 * model-gateway offer-binding): bound to a tool THIS run holds, run on the
 * next turn's yes (TURN_READER acceptsOffer) through the answer path that
 * holds that tool, under the tool's own authorize step and approval rules.
 * An offer bound to nothing is removed from the answer, by its recorded
 * sentence (structure, never a word list): Q never offers what it cannot
 * then do.
 */

/** A tool this run holds, as the specialist may offer it. Trusted text. */
export type OfferableTool = {
  readonly name: string;
  readonly does: string;
};

/** What the specialist's one offer may be bound to on this run. */
export type SpecialistOffers = {
  readonly tools: readonly OfferableTool[];
  /** A document writer is composed (WRITE_DOCUMENT is honoured). */
  readonly documents: boolean;
};

/** The run's own tools (C2 projection), as offers the specialist may make. */
export function specialistOffersOf(
  capabilities: readonly QCapability[],
  documents: boolean,
): SpecialistOffers {
  const seen = new Set<string>();
  const tools: OfferableTool[] = [];
  for (const capability of capabilities) {
    if (capability.performedBy.kind !== "TOOL") continue;
    const name = capability.performedBy.providerName;
    if (seen.has(name) || !specialistMayOffer(name, null)) continue;
    seen.add(name);
    tools.push({ name, does: capability.does });
  }
  return { tools, documents };
}

/**
 * An offer that would settle an uncertainty goes through the route the
 * relationship allows and its materiality check, which only the answer
 * path runs (model-gateway uncertainty.ts). The specialist does not bind
 * one, so it is not said here.
 */
function specialistMayOffer(name: string, about: string | null): boolean {
  if (UNCERTAINTY_VEHICLES.has(name)) return false;
  return about === null || !MESSAGE_TO_COMPANY_TOOLS.has(name);
}

/** Trusted environment note: the tools the one closing offer may name. */
export function specialistOfferNote(offers: SpecialistOffers): string {
  const listed = offers.tools
    .slice(0, 40)
    .map((tool) => `${tool.name} (${tool.does.replace(/\s+/gu, " ").trim()})`);
  if (offers.documents) {
    listed.push(`${ANALYST_OFFER_DOCUMENT} (write a document for them)`);
  }
  return listed.length === 0
    ? "You call no tools in this turn and none can be offered: make no offer to do anything (leave offer null); an offer is removed."
    : `You call no tools in this turn. Your one closing offer, if any, is done on their next turn, after they say yes, by exactly one of these (one that acts is prepared for their approval first, never done by the yes): ${listed.join("; ")}. Record it in offer with that exact name; an offer of anything else is removed.`;
}

/**
 * The model's offer, bound to this run's offerable tools. Read through the
 * schema: the field is the model's, defaulted by the parse in production
 * and absent from a hand-built result.
 */
export function bindSpecialistOffer(
  analyst: object | undefined,
  offers: SpecialistOffers | undefined,
): OfferBinding {
  const raw =
    analyst !== undefined && "offer" in analyst ? analyst.offer : null;
  const read = ModelOfferV35Schema.nullable().safeParse(raw);
  if (!read.success || read.data === null) return { kind: "NONE" };
  const offer = read.data;
  const held = new Set(
    (offers?.tools ?? [])
      .map((tool) => tool.name)
      .filter((name) => specialistMayOffer(name, offer.about)),
  );
  return bindOffer(offer, {
    holdsTool: (name) => held.has(name),
    documents: offers?.documents === true,
  });
}

/**
 * The sentences removed from the answer as action talk, with an offer
 * bound to nothing among them. `actionTalk` may be absent from a
 * hand-built result.
 */
export function withUnboundOffer(
  actionTalk: readonly string[] | undefined,
  binding: OfferBinding,
): readonly string[] | undefined {
  return binding.kind === "UNBOUND"
    ? [...(actionTalk ?? []), binding.said]
    : actionTalk;
}

/** The bound offer, for the result; null when there is none. */
export function boundOffer(binding: OfferBinding): QRecordedOffer | null {
  return binding.kind === "BOUND" ? binding.offer : null;
}

/**
 * The specialist's bound offer, recorded only while its sentence still
 * stands in what the person reads (offerStanding): a later guard may have
 * removed it, and an offer that is not said is not recorded.
 */
export function standingSpecialistOffer(
  offer: QRecordedOffer | null | undefined,
  said: string,
): QRecordedOffer | null {
  return offer === null || offer === undefined
    ? null
    : offerStanding({ kind: "BOUND", offer }, said);
}
