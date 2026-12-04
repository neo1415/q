import type { FounderStart } from "@capital-q/contracts";

/**
 * A founder's first answer on Home after onboarding (coordinator 25 Oct):
 * the record is put together by q-core (`founderStartOf`, shared with the
 * arrival briefing the Q API assembles); the lines Q says are here.
 */
export type { FounderStart } from "@capital-q/contracts";
export { founderStartOf } from "@capital-q/q-core/arrival";

/** "a", "a and b", "a, b and c". */
function listed(parts: readonly string[]): string {
  if (parts.length <= 1) return parts[0] ?? "";
  return `${parts.slice(0, -1).join(", ")} and ${parts.at(-1) ?? ""}`;
}

/** The first answer's lines, in the order Q says them. */
export function founderStartLines(start: FounderStart): readonly string[] {
  const { areas } = start;
  const lines: string[] = [];
  if (areas.total === 0 || areas.unknown === areas.total) {
    lines.push(
      "I haven't been able to assess your readiness yet: nothing investors look at is shared so far.",
    );
  } else {
    const parts = [
      areas.strong > 0 ? `${String(areas.strong)} strong` : null,
      areas.developing > 0 ? `${String(areas.developing)} developing` : null,
      areas.gap > 0
        ? `${String(areas.gap)} with ${areas.gap === 1 ? "a gap" : "gaps"}`
        : null,
      areas.unknown > 0 ? `${String(areas.unknown)} not shared yet` : null,
    ].filter((part): part is string => part !== null);
    lines.push(
      `Here's where you stand across the ${String(areas.total)} areas investors look at: ${listed(parts)}.`,
    );
  }
  if (start.gaps.length > 0) {
    lines.push(
      `${start.gaps.length === 1 ? "The gap" : "The gaps"} to close first: ${listed(start.gaps.map((gap) => gap.replace(/[.\s]+$/u, "")))}.`,
    );
  }
  if (start.next !== null) {
    lines.push(`The one thing to do next: ${start.next.title}.`);
  }
  if (start.working.length > 0) {
    lines.push(`What I'm working on: ${listed(start.working)}.`);
  }
  return lines;
}
