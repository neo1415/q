import type {
  QArrivalDecision,
  QOnboardingState,
  QOwnJourney,
} from "@capital-q/contracts";

/**
 * Where somebody who has just signed in goes (owner directive 2026-10-16,
 * "Registration"; moved from the web's welcome page, page loaders item 5).
 * Pure: the onboarding state and workspaces are the server's reads under
 * the person's own token; the rest is what only the device knows.
 *
 *   - UNFINISHED  → treated as arrived (no gate); Home offers the setup back.
 *   - DONE, with more than one workspace and none chosen on this device →
 *     the workspace chooser.
 *   - DONE        → Home.
 *   - NEW with a journey chosen at registration → the welcome, set for that
 *     journey: Q does not ask "raising or investing?" a second time.
 *   - NEW without one → the welcome with the role question.
 *
 * The journey chosen at registration is text the person chose; it decides
 * which welcome they see and is authority for nothing.
 */
export function decideArrival(input: {
  readonly state: QOnboardingState;
  readonly again: boolean;
  readonly workspaces: readonly unknown[];
  readonly workspaceChosen: boolean;
  readonly intendedJourney: QOwnJourney | null;
}): QArrivalDecision {
  const { state } = input;
  if (!input.again) {
    if (state.kind === "UNFINISHED" || state.kind === "DONE") {
      return input.workspaces.length > 1 && !input.workspaceChosen
        ? { kind: "CHOOSE_WORKSPACE" }
        : { kind: "HOME" };
    }
  }
  return {
    kind: "WELCOME",
    // Somebody who already belongs somewhere and came back on purpose is
    // offered both journeys, not the one they signed up for.
    journey:
      state.kind === "NEW" && input.workspaces.length === 0
        ? input.intendedJourney
        : null,
  };
}
