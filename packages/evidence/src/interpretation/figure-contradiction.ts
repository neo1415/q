import type { CorrelationId } from "@capital-q/contracts";
import type { ActorContext } from "@capital-q/security";

import type { EvidenceService } from "../application/service.js";
import {
  ClaimIdSchema,
  EvidenceItemIdSchema,
  type Claim,
  type EvidenceSourceType,
  type LifecycleStatus,
} from "../contracts/index.js";
import { ClaimRevisionConflictError } from "../domain/errors.js";
import {
  claimDate,
  figureSeriesKey,
  STATED_FIGURE_METRICS,
  statedFigureAmountWords,
  statedFigureDateWords,
  StatedFigureValueSchema,
  type StatedFigureValue,
} from "./stated-figure.js";

/**
 * A8 remainder, the founder's contradiction screen. Every figure path
 * (conversation, deck, public page) keeps a different value for the same
 * metric and date beside the first, both CURRENT, the new evidence linked
 * CONTRADICTS: contradictions coexist until a person reconciles them.
 * This module is that reconciliation, and nothing else decides it.
 *
 *   - Listing groups the company's figure claims by key and date; a group
 *     holding two or more different values is one contradiction. Each
 *     reading carries its value, how it is supported and where it came
 *     from (their words to Q, a document page, a public page). A source
 *     that cannot be read stays unknown, never guessed.
 *   - Settling writes revisions only, through `reviseClaim` (revision row,
 *     projection, audit, claim.changed in one transaction): the founder's
 *     pick stays (or becomes again) CURRENT, every other reading becomes
 *     SUPERSEDED with the reason kept. "Both stand" marks each reading
 *     CONTRADICTORY, the ADR-001 lifecycle for an acknowledged
 *     disagreement. No value is changed, nothing is deleted, and the
 *     larger number is never preferred by code.
 *   - Authority stays with Evidence: every read and write is as the actor,
 *     inside their tenant, on a subject their organisation owns.
 */

export type FigureContradictionEvidence = Pick<
  EvidenceService,
  | "listClaims"
  | "getClaim"
  | "reviseClaim"
  | "getEvidenceSource"
  | "getEvidenceItem"
>;

export type FigureReadingSource = {
  /** Where the reading came from; null when its source cannot be read. */
  readonly kind: "CONVERSATION" | "DOCUMENT" | "PUBLIC_WEB" | "OTHER" | null;
  readonly title: string | null;
  /** The document page or slide, when the reading has one. */
  readonly page: number | null;
};

export type FigureReading = {
  readonly claimId: string;
  readonly value: StatedFigureValue;
  readonly valueWords: string;
  readonly statement: string;
  readonly truthClass: Claim["truthClass"];
  readonly evidenceStatus: Claim["evidenceStatus"];
  readonly lifecycleStatus: LifecycleStatus;
  readonly recordedAt: string;
  readonly source: FigureReadingSource;
};

export type FigureContradiction = {
  readonly claimKey: string;
  readonly label: string;
  readonly asOf: string | null;
  readonly dateWords: string;
  /** OPEN until the founder settles it; BOTH_STAND once they let both stand. */
  readonly status: "OPEN" | "BOTH_STAND";
  readonly readings: readonly FigureReading[];
};

/** At most this many contradictions are listed; the newest first. */
export const FIGURE_CONTRADICTIONS_MAX = 20;
/** A contradiction carries at most this many readings. */
export const FIGURE_READINGS_MAX = 10;

const LIVE: ReadonlySet<LifecycleStatus> = new Set<LifecycleStatus>([
  "CURRENT",
  "CONTRADICTORY",
]);

const COMPANY_FIGURE_KEY = /^(?:traction|financial)\.[a-z][a-z0-9_]{0,62}$/u;

/** A stored figure value, as the figure paths write it; null for anything else. */
export function figureValueOf(
  claim: Pick<Claim, "structuredValue">,
): StatedFigureValue | null {
  const stored = claim.structuredValue;
  if (stored === null) return null;
  const kind = stored["kind"];
  const raw =
    kind === "MONEY"
      ? {
          kind,
          amount:
            typeof stored["amount"] === "number"
              ? String(stored["amount"])
              : stored["amount"],
          currency: stored["currency"],
        }
      : { kind, value: stored["value"] };
  const parsed = StatedFigureValueSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

/** Two readings agree when they are the same amount in the same unit. */
export function valueKey(value: StatedFigureValue): string {
  return value.kind === "MONEY"
    ? `MONEY:${value.currency}:${String(Number(value.amount))}`
    : `${value.kind}:${String(value.value)}`;
}

/** "MRR", "licensed seats": the label the figure readers already use. */
export function figureLabelOf(claimKey: string): string {
  const listed = Object.values(STATED_FIGURE_METRICS).find(
    (metric) => metric.claimKey === claimKey,
  );
  if (listed !== undefined) return listed.label;
  return claimKey.slice(claimKey.indexOf(".") + 1).replaceAll("_", " ");
}

const SOURCE_KINDS: ReadonlySet<EvidenceSourceType> = new Set([
  "CONVERSATION",
  "DOCUMENT",
  "PUBLIC_WEB",
]);

/**
 * Where one reading came from: the source its first revision names, and
 * the page of the evidence item that supports it. Each read is as the
 * actor; a read that fails leaves that part unknown.
 */
async function sourceOf(
  evidence: FigureContradictionEvidence,
  actor: ActorContext,
  claim: Claim,
): Promise<FigureReadingSource> {
  const read = await evidence
    .getClaim({ actor, claimId: claim.id })
    .catch(() => null);
  if (read === null) return { kind: null, title: null, page: null };
  const first = [...read.revisions].sort(
    (a, b) => a.revisionNumber - b.revisionNumber,
  )[0];
  const support = read.evidence.find(
    (link) => link.relationship === "SUPPORTS",
  );
  const [source, item] = await Promise.all([
    first?.sourceId == null
      ? null
      : evidence
          .getEvidenceSource({ actor, sourceId: first.sourceId })
          .catch(() => null),
    support === undefined
      ? null
      : evidence
          .getEvidenceItem({
            actor,
            evidenceItemId: EvidenceItemIdSchema.parse(support.evidenceItemId),
          })
          .catch(() => null),
  ]);
  const page =
    item !== null && item.locator.kind === "document"
      ? (item.locator.page ?? null)
      : null;
  if (source === null) return { kind: null, title: null, page };
  return {
    kind: SOURCE_KINDS.has(source.sourceType)
      ? (source.sourceType as FigureReadingSource["kind"])
      : "OTHER",
    title: source.title,
    page,
  };
}

export type FigureContradictionGroup = {
  readonly claimKey: string;
  readonly asOf: string | null;
  readonly claims: readonly {
    readonly claim: Claim;
    readonly value: StatedFigureValue;
  }[];
};

/** The company's figure claims that disagree, by key and date (no source reads). */
export async function figureContradictionGroups(
  evidence: Pick<EvidenceService, "listClaims">,
  actor: ActorContext,
  companyId: string,
): Promise<readonly FigureContradictionGroup[]> {
  const claims = await evidence.listClaims({
    actor,
    subject: { subjectType: "COMPANY", subjectId: companyId },
  });
  const groups = new Map<string, FigureContradictionGroup>();
  for (const claim of claims) {
    if (!LIVE.has(claim.lifecycleStatus)) continue;
    if (!COMPANY_FIGURE_KEY.test(claim.claimKey)) continue;
    const value = figureValueOf(claim);
    if (value === null) continue;
    const asOf = claimDate(claim);
    // Decision 116: an older spelling of a series is the same measure.
    const series = figureSeriesKey(claim.claimKey);
    const key = `${series}|${asOf ?? ""}`;
    const group = groups.get(key) ?? {
      claimKey: series,
      asOf,
      claims: [],
    };
    groups.set(key, { ...group, claims: [...group.claims, { claim, value }] });
  }
  return [...groups.values()]
    .filter(
      (group) => new Set(group.claims.map((c) => valueKey(c.value))).size > 1,
    )
    .map((group) => ({
      ...group,
      claims: [...group.claims]
        .sort((a, b) => a.claim.createdAt.localeCompare(b.claim.createdAt))
        .slice(0, FIGURE_READINGS_MAX),
    }))
    .sort((a, b) => newest(b).localeCompare(newest(a)))
    .slice(0, FIGURE_CONTRADICTIONS_MAX);
}

const newest = (group: FigureContradictionGroup): string =>
  group.claims.reduce(
    (latest, { claim }) =>
      claim.createdAt > latest ? claim.createdAt : latest,
    "",
  );

/**
 * The founder's own company's contradicting figures, each reading with its
 * value, support and source. Another organisation's company is the
 * service's own "not found".
 */
export async function listFigureContradictions(
  evidence: FigureContradictionEvidence,
  actor: ActorContext,
  companyId: string,
): Promise<readonly FigureContradiction[]> {
  const groups = await figureContradictionGroups(evidence, actor, companyId);
  return Promise.all(
    groups.map(async (group) => ({
      claimKey: group.claimKey,
      label: figureLabelOf(group.claimKey),
      asOf: group.asOf,
      dateWords: statedFigureDateWords(group.asOf),
      status: group.claims.every(
        ({ claim }) => claim.lifecycleStatus === "CONTRADICTORY",
      )
        ? ("BOTH_STAND" as const)
        : ("OPEN" as const),
      readings: await Promise.all(
        group.claims.map(async ({ claim, value }) => ({
          claimId: claim.id,
          value,
          valueWords: statedFigureAmountWords(value),
          statement: claim.statement,
          truthClass: claim.truthClass,
          evidenceStatus: claim.evidenceStatus,
          lifecycleStatus: claim.lifecycleStatus,
          recordedAt: claim.createdAt,
          source: await sourceOf(evidence, actor, claim),
        })),
      ),
    })),
  );
}

/**
 * The open contradiction holding exactly these claims, as it stands now;
 * null when it changed (a reading added, settled or withdrawn) or is not
 * theirs. An approval binds to the readings it named.
 */
export async function figureContradictionOf(
  evidence: Pick<EvidenceService, "listClaims">,
  actor: ActorContext,
  companyId: string,
  claimIds: readonly string[],
): Promise<FigureContradictionGroup | null> {
  const wanted = new Set(claimIds);
  const groups = await figureContradictionGroups(evidence, actor, companyId);
  return (
    groups.find(
      (group) =>
        group.claims.length === wanted.size &&
        group.claims.every(({ claim }) => wanted.has(claim.id)),
    ) ?? null
  );
}

export type FigureContradictionSettlement = {
  readonly outcome: "SETTLED" | "BOTH_STAND" | "ALREADY_SETTLED" | "CHANGED";
  /** The reading kept as the company's figure; null when both stand. */
  readonly keptClaimId: string | null;
  /** Revisions written by this settlement. */
  readonly revised: number;
};

const ONE_RETRY = 1;

/**
 * A repeated "keep this one": the kept reading is CURRENT and every other
 * named reading SUPERSEDED, all about this company. Read as the actor.
 */
export async function figureContradictionSettled(
  evidence: Pick<EvidenceService, "getClaim">,
  command: {
    readonly actor: ActorContext;
    readonly companyId: string;
    readonly claimIds: readonly string[];
    readonly keep: string | null;
  },
): Promise<boolean> {
  if (command.keep === null) return false;
  const claims = await Promise.all(
    command.claimIds.map((claimId) =>
      evidence
        .getClaim({
          actor: command.actor,
          claimId: ClaimIdSchema.parse(claimId),
        })
        .then((read) => read.claim)
        .catch(() => null),
    ),
  );
  const kept = claims.find((claim) => claim?.id === command.keep) ?? null;
  const keptValue = kept === null ? null : figureValueOf(kept);
  if (keptValue === null) return false;
  return claims.every((claim) => {
    if (
      claim === null ||
      claim.subjectType !== "COMPANY" ||
      claim.subjectId !== command.companyId
    ) {
      return false;
    }
    const value = figureValueOf(claim);
    const agrees = value !== null && valueKey(value) === valueKey(keptValue);
    return claim.lifecycleStatus === (agrees ? "CURRENT" : "SUPERSEDED");
  });
}

/** Revise one claim's lifecycle only, re-reading once on a concurrent revision. */
async function reviseLifecycle(
  evidence: Pick<EvidenceService, "getClaim" | "reviseClaim">,
  actor: ActorContext,
  claimId: string,
  lifecycleStatus: LifecycleStatus,
  changeReason: string,
  correlationId: CorrelationId,
): Promise<boolean> {
  for (let attempt = 0; ; attempt += 1) {
    const { claim } = await evidence.getClaim({
      actor,
      claimId: ClaimIdSchema.parse(claimId),
    });
    if (claim.lifecycleStatus === lifecycleStatus) return false;
    try {
      await evidence.reviseClaim({
        actor,
        correlationId,
        input: {
          claimId: claim.id,
          expectedRevisionNumber: claim.currentRevisionNumber,
          lifecycleStatus,
          changeReason: changeReason.slice(0, 500),
        },
      });
      return true;
    } catch (error: unknown) {
      if (
        !(error instanceof ClaimRevisionConflictError) ||
        attempt >= ONE_RETRY
      ) {
        throw error;
      }
    }
  }
}

/**
 * Settles one contradiction as the founder chose: `keep` names the reading
 * that is the company's figure (the others become SUPERSEDED), or null to
 * let every reading stand as CONTRADICTORY. Called only with the approved
 * payload. Safe to repeat: readings already in the chosen state are not
 * revised again. If the readings changed since they were shown, nothing is
 * written (CHANGED).
 */
export async function settleFigureContradiction(
  evidence: Pick<EvidenceService, "listClaims" | "getClaim" | "reviseClaim">,
  command: {
    readonly actor: ActorContext;
    readonly companyId: string;
    readonly claimIds: readonly string[];
    readonly keep: string | null;
    readonly correlationId: CorrelationId;
  },
): Promise<FigureContradictionSettlement> {
  const { actor, correlationId, keep } = command;
  const group = await figureContradictionOf(
    evidence,
    actor,
    command.companyId,
    command.claimIds,
  );
  if (keep !== null && !command.claimIds.includes(keep)) {
    return { outcome: "CHANGED", keptClaimId: null, revised: 0 };
  }
  if (group === null) {
    return (await figureContradictionSettled(evidence, command))
      ? { outcome: "ALREADY_SETTLED", keptClaimId: keep, revised: 0 }
      : { outcome: "CHANGED", keptClaimId: null, revised: 0 };
  }
  const label = figureLabelOf(group.claimKey);
  const date = statedFigureDateWords(group.asOf);
  const when = date === "undated" ? "" : ` ${date}`;
  let revised = 0;
  if (keep === null) {
    for (const { claim, value } of group.claims) {
      const others = group.claims
        .filter((other) => other.claim.id !== claim.id)
        .map((other) => statedFigureAmountWords(other.value));
      const wrote = await reviseLifecycle(
        evidence,
        actor,
        claim.id,
        "CONTRADICTORY",
        `The company let both figures stand: ${label}${when} of ${statedFigureAmountWords(value)}, beside ${others.join(" and ")}.`,
        correlationId,
      );
      if (wrote) revised += 1;
    }
    return {
      outcome: revised === 0 ? "ALREADY_SETTLED" : "BOTH_STAND",
      keptClaimId: null,
      revised,
    };
  }
  const kept = group.claims.find(({ claim }) => claim.id === keep);
  if (kept === undefined) {
    return { outcome: "CHANGED", keptClaimId: null, revised: 0 };
  }
  const keptWords = statedFigureAmountWords(kept.value);
  const agrees = (value: StatedFigureValue) =>
    valueKey(value) === valueKey(kept.value);
  // The disagreeing readings first: a figure is never left with two
  // different CURRENT values because the kept one was revised first. A
  // reading of the same value agrees with the pick and stays (or becomes
  // again) CURRENT.
  for (const { claim, value } of group.claims) {
    if (agrees(value)) continue;
    const wrote = await reviseLifecycle(
      evidence,
      actor,
      claim.id,
      "SUPERSEDED",
      `Settled by the company: ${label}${when} is ${keptWords}; this reading is kept in the history.`,
      correlationId,
    );
    if (wrote) revised += 1;
  }
  for (const { claim, value } of group.claims) {
    if (!agrees(value)) continue;
    const wrote = await reviseLifecycle(
      evidence,
      actor,
      claim.id,
      "CURRENT",
      `Settled by the company: kept as the ${label}${when}.`,
      correlationId,
    );
    if (wrote) revised += 1;
  }
  return {
    outcome: revised === 0 ? "ALREADY_SETTLED" : "SETTLED",
    keptClaimId: kept.claim.id,
    revised,
  };
}
