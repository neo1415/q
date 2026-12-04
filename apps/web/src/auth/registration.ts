import { z } from "zod";

import type { QArrivalDecision } from "@capital-q/contracts";
import { decideArrival } from "@capital-q/q-core/arrival";

/**
 * Registration's one decision (owner directive 2026-10-16, "Registration").
 *
 * Somebody creating an account says which journey they are here for:
 * raising (the founder journey) or investing (the investor journey). That
 * choice initialises the first journey and nothing more. It is NOT a
 * classification of the person: Person ≠ Organisation ≠ Membership/Role,
 * so the same person may later start the other journey, hold memberships
 * on both sides, or join somebody else's team. Authority still comes only
 * from memberships the server resolves; this is text the person chose.
 *
 * Somebody arriving from an invitation link chooses nothing: the
 * invitation already says which organisation, and in which role, they are
 * joining. Asking them "founder or investor?" would invite them to set up
 * a second company next to the one they were invited into.
 */

export const REGISTRATION_JOURNEYS = ["founder", "investor"] as const;
export type RegistrationJourney = (typeof REGISTRATION_JOURNEYS)[number];
export const RegistrationJourneySchema = z.enum(REGISTRATION_JOURNEYS);

/** The `user_metadata` key the choice is carried under across a confirmation email. */
export const INTENDED_JOURNEY_KEY = "intended_journey";

/** A return path that is an invitation link (`/join/<token>`). */
export function isInvitationReturn(next: string): boolean {
  return /^\/join\/[A-Za-z0-9_-]+$/u.test(next);
}

/** How the organisation field reads, for whichever journey is chosen. */
export function organisationFieldFor(journey: RegistrationJourney | null): {
  readonly label: string;
  readonly description: string;
} {
  switch (journey) {
    case "founder":
      return {
        label: "Company name",
        description:
          "Optional. Q starts your company from it; you confirm it before it is saved.",
      };
    case "investor":
      return {
        label: "Fund or firm name",
        description:
          "Optional. Leave it empty if you invest under your own name.",
      };
    case null:
      return {
        label: "Company or fund",
        description: "Optional. It helps Q find the right you.",
      };
  }
}

/** A workspace the person can act in, as the arrival chooser shows it. */
export type ArrivalWorkspace = {
  readonly organisationId: string;
  readonly active: boolean;
};

/**
 * What `/welcome` does with somebody who has arrived: Home, the workspace
 * chooser, or the welcome set for a journey. The rule is q-core's (page
 * loaders item 5): the Q API answers it as `arrival` on
 * `GET /v1/q/me/context`, so a phone and the web decide alike.
 */
export type Arrival = QArrivalDecision;
export { decideArrival };

/**
 * Set once the person picks a workspace on arrival. A session cookie: it
 * lasts for this browser session, so the chooser appears once per sign-in
 * rather than on every visit to `/`. It decides nothing about authority;
 * the active context is still the server's to resolve.
 */
export const WORKSPACE_CHOSEN_COOKIE = "cq_workspace_chosen";
