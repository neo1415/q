import type { FounderStart, ReadinessDto } from "@capital-q/contracts";

/**
 * A founder's first answer on Home after onboarding (coordinator 25 Oct):
 * where they stand, the gaps, the one thing to do next and what Q is
 * working on. Pure and deterministic, from the stored readiness
 * assessment and the jobs read; nothing is composed by a model. An area
 * not assessed is "not shared yet", never a gap or a zero.
 */

const PRIORITY = { NOW: 0, NEXT: 1, LATER: 2 } as const;

export function founderStartOf(
  readiness: ReadinessDto | null,
  jobs: readonly { readonly status: string; readonly goal: string }[],
): FounderStart | null {
  if (readiness === null) return null;
  const count = (status: string) =>
    readiness.pillars.filter((pillar) => pillar.status === status).length;
  const next =
    [...readiness.actions]
      .filter((action) => action.state === "OPEN")
      .sort((a, b) => PRIORITY[a.priority] - PRIORITY[b.priority])[0] ?? null;
  return {
    areas: {
      total: readiness.pillars.length,
      strong: count("STRONG"),
      developing: count("DEVELOPING"),
      gap: count("GAP"),
      unknown: count("UNKNOWN"),
    },
    gaps: readiness.blockers.slice(0, 3).map((blocker) => blocker.title),
    next:
      next === null
        ? null
        : { title: next.title.replace(/[.\s]+$/u, ""), href: next.href },
    working: jobs
      .filter((job) => job.status === "PLANNING" || job.status === "RUNNING")
      .slice(0, 2)
      .map((job) =>
        job.goal
          .trim()
          .replace(/[.\s]+$/u, "")
          .slice(0, 120),
      )
      .filter((goal) => goal.length > 0),
  };
}
