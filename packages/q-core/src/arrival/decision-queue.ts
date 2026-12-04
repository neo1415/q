import type {
  NamedPicture,
  QApprovalView,
  QPendingApproval,
  QWorkDoneItemDto,
  WorkforceDraftDto,
  WorkforceJobDetailDto,
} from "@capital-q/contracts";

/**
 * The decision queue (moved from the web's Work page, mobile phase 2, so
 * the Q API's arrival briefing and the Work page group decisions by one
 * rule). Code turns what the server recorded into what needs the person:
 * one card per decision, grouped per company or person. The writer and
 * reviewer's drafts are never rows of their own: they hang off the
 * decision or the message they produced. Nothing here decides anything.
 */

/** Why Q held a message back, in the person's words, by outcome reason. */
export const HELD_WORDS: Readonly<Record<string, string>> = {
  BELOW_BAR:
    "Held after two tries: it still didn't reach your bar. Read it, send your own, or let it go.",
  INTEGRITY: "It would have said something Capital Q can't stand behind.",
  REVIEW_UNAVAILABLE:
    "Q's reviewer couldn't check it, so it wasn't sent. Send it as it is, edit it, or ask Q to try again.",
  WRITER_GAVE_UP: "It couldn't be written honestly from what you approved.",
  CODE_CHECK: "A redraft broke a rule for this conversation.",
  THREAD_MISMATCH:
    "Held: it still didn't answer what they last asked or offered.",
};

/** The drafts behind one message, oldest first (draft 1, its redrafts). */
export function draftChain(
  drafts: readonly WorkforceDraftDto[],
  last: WorkforceDraftDto,
): readonly WorkforceDraftDto[] {
  const byId = new Map(drafts.map((draft) => [draft.id, draft]));
  const chain: WorkforceDraftDto[] = [last];
  let at: WorkforceDraftDto | undefined = last;
  while (at?.parentDraftId != null && chain.length < 8) {
    at = byId.get(at.parentDraftId);
    if (at !== undefined) chain.unshift(at);
  }
  return chain;
}

/** One approval card, with what is known about it. */
export type Decision = {
  readonly kind: "APPROVAL";
  readonly approvalId: string;
  readonly summary: string;
  readonly at: string;
  readonly named: NamedPicture | null;
  /** The card read in full (its exact bound content); null: not read yet. */
  readonly view: QApprovalView | null;
  /** The drafts behind its message, oldest first; empty when none. */
  readonly drafts: readonly WorkforceDraftDto[];
};

/** A message Q held and did not send: the person reads it and decides. */
export type HeldDecision = {
  readonly kind: "HELD";
  readonly draftId: string;
  readonly body: string;
  readonly reason: string;
  readonly at: string;
  readonly drafts: readonly WorkforceDraftDto[];
};

export type DecisionGroup = {
  readonly key: string;
  /** The other side's name, as the drafts or the done list recorded it. */
  readonly name: string | null;
  readonly named: NamedPicture | null;
  readonly relationshipId: string | null;
  readonly items: readonly (Decision | HeldDecision)[];
  readonly at: string;
};

/** The relationship an approval's action is aimed at, if it names one. */
export function relationshipOf(view: QApprovalView | null): string | null {
  for (const one of view?.action.targets ?? []) {
    if (one.kind === "RELATIONSHIP") return one.relationshipId;
  }
  return null;
}

/** The drafts behind the card an approval binds to. */
export function draftsForApproval(
  jobs: readonly WorkforceJobDetailDto[],
  approvalId: string,
): readonly WorkforceDraftDto[] {
  for (const job of jobs) {
    const last = job.drafts.find(
      (draft) => draft.outcome?.approvalId === approvalId,
    );
    if (last !== undefined) return draftChain(job.drafts, last);
  }
  return [];
}

/** How long a held draft stays a decision before it is history. */
const HELD_DAYS = 7;

/**
 * Held drafts still worth a decision: the latest per counterpart, within
 * a week, and not followed by a later message to them that was sent or
 * offered (that one superseded it).
 */
export function heldDecisions(
  jobs: readonly WorkforceJobDetailDto[],
  now: number,
  dismissed: ReadonlySet<string> = new Set(),
): readonly (HeldDecision & { readonly name: string | null })[] {
  const all = jobs.flatMap((job) =>
    job.drafts.map((draft) => ({ job, draft })),
  );
  const out: (HeldDecision & { readonly name: string | null })[] = [];
  const seen = new Set<string>();
  const newestFirst = [...all].sort((a, b) =>
    b.draft.createdAt.localeCompare(a.draft.createdAt),
  );
  for (const { job, draft } of newestFirst) {
    const name = draft.counterpartName;
    const who = name ?? draft.id;
    if (seen.has(who)) continue;
    if (draft.outcome === null) continue;
    seen.add(who);
    if (draft.outcome.outcome !== "HELD") continue;
    if (dismissed.has(draft.id)) continue;
    if (now - Date.parse(draft.createdAt) > HELD_DAYS * 86_400_000) continue;
    out.push({
      kind: "HELD",
      draftId: draft.id,
      body: draft.body,
      reason:
        HELD_WORDS[draft.outcome.reason ?? ""] ??
        "Q didn't send it. Read it and decide.",
      at: draft.createdAt,
      drafts: draftChain(job.drafts, draft),
      name,
    });
  }
  return out;
}

/**
 * The decision queue: one group per company or person, newest first;
 * inside a group, its cards newest first. A group is keyed by the
 * relationship where the card names one, else by who it is aimed at.
 */
export function decisionGroups(input: {
  readonly approvals: readonly QPendingApproval[];
  readonly views: ReadonlyMap<string, QApprovalView>;
  readonly jobs: readonly WorkforceJobDetailDto[];
  readonly now: number;
  readonly dismissedHeld?: ReadonlySet<string> | undefined;
  /** Names and relationships already known (from the done list). */
  readonly known?: readonly QWorkDoneItemDto[] | undefined;
}): readonly DecisionGroup[] {
  const groups = new Map<
    string,
    {
      key: string;
      name: string | null;
      named: NamedPicture | null;
      relationshipId: string | null;
      items: (Decision | HeldDecision)[];
      at: string;
    }
  >();
  const relationshipByName = new Map<string, string>();
  for (const item of input.known ?? []) {
    if (
      item.counterpartName != null &&
      item.relationshipId != null &&
      !relationshipByName.has(item.counterpartName)
    ) {
      relationshipByName.set(item.counterpartName, item.relationshipId);
    }
  }
  const add = (
    key: string,
    seed: Omit<DecisionGroup, "items" | "at" | "key">,
    item: Decision | HeldDecision,
  ) => {
    const group = groups.get(key) ?? {
      key,
      ...seed,
      items: [],
      at: item.at,
    };
    group.items.push(item);
    if (item.at > group.at) group.at = item.at;
    group.name ??= seed.name;
    group.named ??= seed.named;
    group.relationshipId ??= seed.relationshipId;
    groups.set(key, group);
  };

  for (const approval of input.approvals) {
    const view = input.views.get(approval.approvalId) ?? null;
    const drafts = draftsForApproval(input.jobs, approval.approvalId);
    const name = drafts.at(-1)?.counterpartName ?? null;
    const relationshipId =
      relationshipOf(view) ??
      (name === null ? null : (relationshipByName.get(name) ?? null));
    const key =
      relationshipId ??
      approval.named?.id ??
      (name === null ? `approval:${approval.approvalId}` : `name:${name}`);
    add(
      key,
      { name, named: approval.named ?? null, relationshipId },
      {
        kind: "APPROVAL",
        approvalId: approval.approvalId,
        summary: approval.summary,
        at: approval.requestedAt,
        named: approval.named ?? null,
        view,
        drafts,
      },
    );
  }

  for (const held of heldDecisions(
    input.jobs,
    input.now,
    input.dismissedHeld,
  )) {
    const relationshipId =
      held.name === null ? null : (relationshipByName.get(held.name) ?? null);
    // Join the group of the same relationship, else the same name.
    const existing = [...groups.values()].find(
      (group) =>
        (relationshipId !== null && group.relationshipId === relationshipId) ||
        (held.name !== null && group.name === held.name),
    );
    const key =
      existing?.key ??
      relationshipId ??
      (held.name === null ? `held:${held.draftId}` : `name:${held.name}`);
    const { name, ...item } = held;
    add(key, { name, named: null, relationshipId }, item);
  }

  return [...groups.values()]
    .map((group) => ({
      ...group,
      items: [...group.items].sort((a, b) => b.at.localeCompare(a.at)),
    }))
    .sort((a, b) => b.at.localeCompare(a.at));
}

/**
 * A chat message card, however it was asked for: Q's own card
 * (`chat.message.send`) or a standing instruction's, which carries the
 * app action's prefixed type (`app.chat.message.send`, audit D-15).
 */
export function isChatSend(type: string | undefined | null): boolean {
  return type === "chat.message.send" || type === "app.chat.message.send";
}

/** The decision's own words for its kind of card. */
export function decisionTitle(item: Decision | HeldDecision): string {
  if (item.kind === "HELD") return "Q held a message";
  const type = item.view?.action.actionType;
  if (isChatSend(type)) return "Reply ready to send";
  if (type === "email.send") return "Email ready to send";
  return item.summary;
}
