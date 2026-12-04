import type {
  NamedPicture,
  QWorkDoneItemDto,
  WorkforceDraftDto,
  WorkforceJobDetailDto,
} from "@capital-q/contracts";

import { draftChain } from "@capital-q/q-core/arrival";

/**
 * Work, around decisions (Zino, 2026-10-08: "I see it and I'm like, okay...
 * so what do I do next?"). Code turns what the server recorded into three
 * answers: what needs the person (one card per decision, grouped per
 * company or person), what Q did for them (grouped per relationship,
 * latest first) and what is still running (one line per job). The writer
 * and reviewer's drafts are never rows of their own: they hang off the
 * decision or the message they produced. Nothing here decides anything.
 */

// The decision queue is shared with the arrival briefing the Q API
// assembles (mobile phase 2): one rule for both, in q-core.
export {
  decisionGroups,
  decisionTitle,
  draftsForApproval,
  heldDecisions,
  isChatSend,
  relationshipOf,
  type Decision,
  type DecisionGroup,
  type HeldDecision,
} from "@capital-q/q-core/arrival";

export type DoneGroup = {
  readonly key: string;
  readonly name: string | null;
  readonly named: NamedPicture | null;
  readonly relationshipId: string | null;
  readonly linkPath: string | null;
  /** Newest first. */
  readonly items: readonly QWorkDoneItemDto[];
};

/**
 * What Q did, per relationship, newest first. Items are read a page at a
 * time by cursor; a later page's items join the groups already shown.
 */
export function doneGroups(
  items: readonly QWorkDoneItemDto[],
): readonly DoneGroup[] {
  const groups = new Map<string, DoneGroup & { items: QWorkDoneItemDto[] }>();
  const sorted = [...items].sort((a, b) => b.at.localeCompare(a.at));
  for (const item of sorted) {
    const key =
      item.relationshipId ??
      item.named?.id ??
      item.linkPath ??
      `done:${item.id}`;
    const group = groups.get(key);
    if (group === undefined) {
      groups.set(key, {
        key,
        name: item.counterpartName ?? null,
        named: item.named ?? null,
        relationshipId: item.relationshipId ?? null,
        linkPath: item.linkPath,
        items: [item],
      });
    } else {
      group.items.push(item);
    }
  }
  return [...groups.values()];
}

/** Merge a further page into the items shown, once each, newest first. */
export function withPage(
  shown: readonly QWorkDoneItemDto[],
  page: readonly QWorkDoneItemDto[],
): readonly QWorkDoneItemDto[] {
  const ids = new Set(shown.map((item) => item.id));
  return [...shown, ...page.filter((item) => !ids.has(item.id))].sort((a, b) =>
    b.at.localeCompare(a.at),
  );
}

/** One line of a relationship's conversation, with Q's part explained. */
export type ThreadLine = {
  readonly id: string;
  readonly side: "THEM" | "US";
  readonly who: string;
  readonly body: string;
  readonly at: string;
  /** Sent by Q for the person: the drafts behind it and why it went. */
  readonly byQ: {
    readonly drafts: readonly WorkforceDraftDto[];
    /** What Q was doing, in the words its step recorded. */
    readonly why: string | null;
    /** The reviewer's verdict on the draft that went, in words. */
    readonly verdict: string | null;
  } | null;
};

const SAME_WINDOW_MS = 10 * 60_000;

/**
 * The conversation as the person judges it: their words, and each message
 * sent for them by Q matched to the draft that produced it (the same text)
 * and to the step that sent it (the same relationship, within minutes).
 */
export function threadLines(input: {
  readonly messages: readonly {
    readonly messageId: string;
    readonly mine: boolean;
    readonly senderName: string;
    readonly body: string | null;
    readonly viaQ: boolean;
    readonly unsent: boolean;
    readonly sentAt: string;
  }[];
  readonly jobs: readonly WorkforceJobDetailDto[];
  readonly done: readonly QWorkDoneItemDto[];
  readonly relationshipId: string;
}): readonly ThreadLine[] {
  const sentDrafts = input.jobs.flatMap((job) =>
    job.drafts
      .filter(
        (draft) =>
          draft.outcome?.outcome === "SENT" ||
          draft.outcome?.outcome === "OFFERED",
      )
      .map((draft) => ({ job, draft })),
  );
  const steps = input.done.filter(
    (item) => item.relationshipId === input.relationshipId,
  );
  const lines: ThreadLine[] = [];
  for (const message of input.messages) {
    if (message.unsent || message.body === null) continue;
    const body = message.body;
    const match = message.mine
      ? sentDrafts.find(({ draft }) => draft.body.trim() === body.trim())
      : undefined;
    const at = Date.parse(message.sentAt);
    const step = steps.find(
      (item) => Math.abs(Date.parse(item.at) - at) <= SAME_WINDOW_MS,
    );
    const grade = match?.draft.grade ?? null;
    const byQ =
      match === undefined && !(message.mine && message.viaQ)
        ? null
        : {
            drafts:
              match === undefined
                ? []
                : draftChain(match.job.drafts, match.draft),
            why: step?.words ?? null,
            verdict:
              grade === null
                ? null
                : grade.passed
                  ? `The reviewer passed it (${(grade.score / 10).toFixed(1)} against a bar of ${(grade.threshold / 10).toFixed(1)}).`
                  : "It went below the reviewer's bar.",
          };
    lines.push({
      id: message.messageId,
      side: message.mine ? "US" : "THEM",
      who: message.senderName,
      body,
      at: message.sentAt,
      byQ,
    });
  }
  return lines;
}

/** "How Q wrote this (3 drafts)". */
export function draftsLabel(drafts: readonly WorkforceDraftDto[]): string {
  return `How Q wrote this (${String(drafts.length)} ${drafts.length === 1 ? "draft" : "drafts"})`;
}
