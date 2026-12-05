import type { QResultBlock } from "@capital-q/contracts";

type FindingBlock = Extract<QResultBlock, { kind: "FINDING" }>;

/**
 * Live, production 32a829646 (fictional investor, typed dock): asked for
 * "the companies I passed on", Q answered with a cited FACT listing them
 * and, beside it, "The current Discover feed has no companies showing." --
 * a FACT standing as Q's own inference, with no evidence and nothing
 * cited. It was false: the feed held about twenty companies. Q had read
 * nothing about the feed that turn; it inferred emptiness from what was
 * not in front of it.
 *
 * The rule is structural, not a word list: a finding typed FACT whose own
 * standing, after grounding, is Q's inference (or unknown) with no
 * evidence and no citation is not a fact (CLAUDE.md: never present
 * inference as fact; unknown stays unknown).
 */
export function isUnsupportedFact(finding: FindingBlock["finding"]): boolean {
  return (
    finding.type === "FACT" &&
    (finding.truthClass === "Q_INFERENCE" ||
      finding.truthClass === "UNKNOWN") &&
    finding.evidenceStatus === "NO_EVIDENCE" &&
    (finding.citations ?? []).length === 0
  );
}

/**
 * The answer's findings with unsupported facts settled, set-wide:
 * - when a finding in the same answer is cited (the turn is answered from
 *   evidence), an unsupported fact beside it is dropped: it adds only a
 *   claim nothing read;
 * - otherwise it is kept as what it is, an INFERENCE, with its own truth
 *   class and evidence status unchanged.
 * Everything else passes through untouched, in order. Citations, truth
 * classes and evidence statuses are never raised here.
 */
export function withoutUnsupportedFacts(
  blocks: readonly QResultBlock[],
): QResultBlock[] {
  const answeredFromEvidence = blocks.some(
    (block) =>
      block.kind === "FINDING" && (block.finding.citations ?? []).length > 0,
  );
  return blocks.flatMap((block): QResultBlock[] => {
    if (block.kind !== "FINDING" || !isUnsupportedFact(block.finding)) {
      return [block];
    }
    if (answeredFromEvidence) return [];
    return [{ ...block, finding: { ...block.finding, type: "INFERENCE" } }];
  });
}
