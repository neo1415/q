import type {
  ArrivalSnapshot,
  ArrivalSnapshotItem,
} from "@capital-q/contracts";

/**
 * W1 (fix): a follow-up on what Q just told them on arrival ("what's the
 * request?", "what did they say?", "did they accept the time?") is
 * answered by code from the Arrival Snapshot: a prepared-context answer
 * with no tool and no model round. Pure. Returns null when the turn is not
 * such a follow-up or does not point at exactly one arrival item, so the
 * normal path handles it.
 */

/**
 * A cheap gate before TURN_SKIM is asked about an arrival follow-up: a
 * pointing word ("they", "it", "the meeting", Nigerian-English "dem",
 * "wetin") or a proper noun after the first word. Most turns fail it and
 * cost nothing.
 */
export function pointsAtArrival(text: string): boolean {
  // A mandate recall is about the declared mandate, never an arrival item.
  if (/\bmandate\b/iu.test(text)) return false;
  // Nor is a question about their own record (K6: "my sectors", "my raise").
  if (
    /\bmy\s+(?:profile|company|raise|round|sectors?|stages?|cheque|check size|geography|exclusions|thesis|criteria|readiness|deck|portfolio|pipeline)\b/iu.test(
      text,
    )
  ) {
    return false;
  }
  if (
    /\b(?:they|them|their|he|she|it|that|this|dem|wetin|abeg|request|ask|meeting|call|time|slot|message|reply|replied|word|back|agree[ds]?|accept(?:ed)?|confirm(?:ed)?|offer|next)\b/iu.test(
      text,
    )
  ) {
    return true;
  }
  // A capital that merely starts a later sentence ("? Remind me") is not a
  // proper noun.
  return /[^\s.?!]\s+[A-Z][A-Za-z]{2,}/u.test(text);
}

export type ArrivalFollowUp = "REQUEST" | "SAID" | "ACCEPTED" | "OPEN";

const REQUEST =
  /\b(?:what(?:'s|s| is| was)\s+(?:the|that|this|their)\s+(?:request|ask)|what\s+(?:do|did|does)\s+(?:they|he|she)\s+(?:want|ask)|what\s+are\s+they\s+(?:asking|requesting)|what\s+is\s+(?:the\s+)?request\s+about)\b/iu;
const SAID =
  /\b(?:what\s+(?:did|do|does)\s+(?:they|he|she)\s+(?:say|write|send|reply)|what(?:'s|s| is| was)\s+(?:their|the)\s+(?:message|reply|note))\b/iu;
const ACCEPTED =
  /\b(?:(?:did|have|has|do|does)\s+(?:they|he|she)\s+(?:accept|confirm|agree|take)|is\s+(?:the|my|that)\s+(?:call|meeting|time|slot)\s+(?:booked|confirmed|set|accepted))\b/iu;

const OPEN =
  /\bopen\s+(?:up\s+)?(?:the|my|our|that|this|their)?\s*(?:conversation|chat|thread|messages?)\b/iu;

export function arrivalFollowUpKind(text: string): ArrivalFollowUp | null {
  if (OPEN.test(text)) return "OPEN";
  if (REQUEST.test(text)) return "REQUEST";
  if (SAID.test(text)) return "SAID";
  if (ACCEPTED.test(text)) return "ACCEPTED";
  return null;
}

/** Items about the same counterpart are one target. */
function sameCounterpart(
  items: readonly ArrivalSnapshotItem[],
): readonly ArrivalSnapshotItem[][] {
  const groups = new Map<string, ArrivalSnapshotItem[]>();
  for (const item of items) {
    if (item.counterpart === null) continue;
    const key = item.counterpart.id;
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  return [...groups.values()];
}

/**
 * Merges one counterpart's items into one: the most recent request first,
 * every other fact from the first item that holds it. OK if any item was
 * read; UNAVAILABLE only when none was.
 */
export function mergeCounterpartItems(
  items: readonly ArrivalSnapshotItem[],
): ArrivalSnapshotItem {
  const sorted = [...items].sort((a, b) => b.since.localeCompare(a.since));
  const readable = sorted.filter((item) => item.availability === "OK");
  const pool = readable.length > 0 ? readable : sorted;
  const base = pool[0] as ArrivalSnapshotItem;
  const first = <T>(
    pick: (item: ArrivalSnapshotItem) => T | null,
  ): T | null => {
    for (const item of pool) {
      const value = pick(item);
      if (value !== null) return value;
    }
    return null;
  };
  const summaries = [
    ...new Set(
      pool.flatMap((item) =>
        item.facts.request === null ? [] : [item.facts.request.summary],
      ),
    ),
  ];
  const request = first((item) => item.facts.request);
  const seen = new Set<string>();
  return {
    ...base,
    availability: readable.length > 0 ? "OK" : "UNAVAILABLE",
    hasConversation: sorted.some((item) => item.hasConversation),
    facts: {
      ...base.facts,
      request:
        request === null
          ? null
          : {
              ...request,
              summary: (summaries.length > 1
                ? `${summaries[0] ?? ""}. Also: ${summaries.slice(1).join("; ")}`
                : (summaries[0] ?? request.summary)
              ).slice(0, 400),
            },
      messageCount: first((item) => item.facts.messageCount),
      latestMessage: first((item) => item.facts.latestMessage),
      theirLatestMessage: first((item) => item.facts.theirLatestMessage),
      meeting: first((item) => item.facts.meeting),
      relationshipState: first((item) => item.facts.relationshipState),
      suggestedNextAction: first((item) => item.facts.suggestedNextAction),
      decisions: pool
        .flatMap((item) => item.facts.decisions)
        .filter((d) => (seen.has(d.kind) ? false : (seen.add(d.kind), true))),
    },
    openPath:
      sorted.find((item) => item.hasConversation)?.openPath ?? base.openPath,
  };
}

/** Capitalised words that start a question, never a counterparty's name. */
const NOT_A_NAME = new Set([
  "a",
  "and",
  "are",
  "but",
  "can",
  "could",
  "did",
  "do",
  "does",
  "has",
  "have",
  "hey",
  "hi",
  "how",
  "i",
  "is",
  "it",
  "ok",
  "okay",
  "please",
  "q",
  "so",
  "that",
  "the",
  "their",
  "them",
  "then",
  "they",
  "this",
  "was",
  "what",
  "whats",
  "when",
  "where",
  "who",
  "why",
  "will",
  "would",
  "yes",
  "no",
  "abeg",
  "wetin",
]);

/** A proper name in the turn (a capitalised word that is not a question word). */
function namesSomeoneElse(text: string): boolean {
  for (const match of text.matchAll(/\b[A-Z][\p{L}'’-]{2,}/gu)) {
    const word = match[0].toLowerCase().replace(/['’]s?$/u, "");
    if (!NOT_A_NAME.has(word)) return true;
  }
  return false;
}

type Target =
  | { readonly kind: "ONE"; readonly item: ArrivalSnapshotItem }
  | { readonly kind: "AMBIGUOUS"; readonly names: readonly string[] }
  | { readonly kind: "NONE" };

function target(
  text: string,
  snapshot: ArrivalSnapshot,
  earlierUserText: readonly string[] = [],
): Target {
  const lower = text.toLowerCase();
  const groups = sameCounterpart(snapshot.items);
  const named = groups.filter((group) => {
    const name = group[0]?.counterpart?.name?.toLowerCase();
    return name !== undefined && name.length > 1 && lower.includes(name);
  });
  // A turn that names someone the snapshot does not hold ("Ledgerfold: did
  // they accept the meeting?" while Q's arrival spoke of TensorGate) is
  // about them, not about whoever Q mentioned: the normal path reads
  // their own brief (R1, int-rc 05e1265f journey A2).
  if (named.length === 0 && namesSomeoneElse(text)) return { kind: "NONE" };
  /**
   * Lane S 2026-10-15 (audit, 10-11 20:24): "let me see what Spheros is
   * saying" was answered, then "open the chat, let me see it myself" was
   * asked "Which one do you mean: Spheros or Shiftwell or ...?". A turn
   * that names no one continues the person's own last turns: the latest of
   * them that names exactly one counterpart here is the one meant. Their
   * own words only, never Q's; two named there still asks.
   */
  if (named.length === 0 && groups.length > 1) {
    for (const said of [...earlierUserText].reverse()) {
      const before = said.toLowerCase();
      const meant = groups.filter((group) => {
        const name = group[0]?.counterpart?.name?.toLowerCase();
        return name !== undefined && name.length > 1 && before.includes(name);
      });
      if (meant.length === 1) {
        return { kind: "ONE", item: mergeCounterpartItems(meant[0] ?? []) };
      }
      if (meant.length > 1) break;
    }
  }
  const pool = named.length > 0 ? named : groups;
  if (pool.length === 1) {
    return { kind: "ONE", item: mergeCounterpartItems(pool[0] ?? []) };
  }
  if (pool.length > 1) {
    return {
      kind: "AMBIGUOUS",
      names: pool.map((group) => group[0]?.counterpart?.name ?? "someone"),
    };
  }
  return { kind: "NONE" };
}

const when = (iso: string | null): string =>
  iso === null
    ? "an unknown time"
    : `${iso.slice(0, 16).replace("T", " ")} UTC`;

/**
 * What an arrival follow-up answers with. `open` is a page the answer
 * actually moves the person to (an OPEN_RECORD_PAGE intent, confirmed by
 * the browser's receipt), never only claimed in words.
 */
export type ArrivalReply = {
  readonly text: string;
  readonly itemKey: string;
  /**
   * Whom an arrival reply is about (the item's counterpart), for the
   * reading to agree with (arrival-reading.ts). Absent for a Daily story.
   */
  readonly about?: string | null;
  readonly open?: {
    readonly page:
      | "RELATIONSHIP_COMPANY"
      | "RELATIONSHIP_INVESTOR"
      | "RELATIONSHIP_COMPANY_MESSAGES"
      | "RELATIONSHIP_INVESTOR_MESSAGES"
      | "DAILY_EDITION";
    readonly id: string;
    /** DAILY_EDITION: the story or section element on the edition page. */
    readonly anchor?: string;
  };
};

export type ArrivalAspect =
  "REQUEST" | "THEIR_MESSAGE" | "MEETING" | "NEXT_STEP";

/**
 * The semantic path: TURN_SKIM named the item (by its key) and the aspect.
 * Null when the snapshot does not hold that item, so the normal path runs.
 */
export function arrivalAspectAnswer(
  snapshot: ArrivalSnapshot | null,
  itemKey: string,
  aspect: ArrivalAspect,
): ArrivalReply | null {
  const picked = snapshot?.items.find((one) => one.key === itemKey);
  if (
    snapshot === null ||
    picked === undefined ||
    picked.counterpart === null
  ) {
    return null;
  }
  const counterpartId = picked.counterpart.id;
  const item = mergeCounterpartItems(
    snapshot.items.filter((one) => one.counterpart?.id === counterpartId),
  );
  if (aspect === "NEXT_STEP") {
    const next = item.facts.suggestedNextAction;
    const name = item.counterpart?.name ?? "them";
    if (item.availability === "UNAVAILABLE" || next === null) {
      return withAbout(
        item.availability === "UNAVAILABLE"
          ? unavailable(item)
          : {
              itemKey: item.key,
              text: `There is nothing waiting on you with ${name} right now.`,
            },
        item,
      );
    }
    return withAbout(
      {
        itemKey: item.key,
        text: `With ${name}: ${next.label}${next.owner === "THEM" ? " (waiting on them)" : ""}.`,
      },
      item,
    );
  }
  return withAbout(
    answerFor(
      aspect === "REQUEST"
        ? "REQUEST"
        : aspect === "THEIR_MESSAGE"
          ? "SAID"
          : "ACCEPTED",
      item,
    ),
    item,
  );
}

function withAbout(
  reply: ArrivalReply | null,
  item: ArrivalSnapshotItem,
): ArrivalReply | null {
  return reply === null
    ? null
    : { ...reply, about: item.counterpart?.name ?? null };
}

function unavailable(item: ArrivalSnapshotItem) {
  return {
    itemKey: item.key,
    text: `I couldn't read the details behind "${item.headline}" just now, so I won't guess. Try again in a moment, or open the conversation.`,
  };
}

export function arrivalFollowUpAnswer(
  text: string,
  snapshot: ArrivalSnapshot | null,
  /** Their own last turns, oldest first, for a turn that names no one. */
  earlierUserText: readonly string[] = [],
): ArrivalReply | null {
  if (snapshot === null) return null;
  const kind = arrivalFollowUpKind(text);
  if (kind === null) return null;
  const picked = target(text, snapshot, earlierUserText);
  // Several counterparts and none named: the turn may be about all of
  // them (QA F-24, live 2026-10-23: "Who has shown interest in us, and what
  // do they want?" was asked "Which one do you mean: A or B or C?"). Never
  // ask and never guess: the answer path reads everyone who has shown
  // interest, with their requests, through its own tools.
  if (picked.kind !== "ONE") return null;
  return withAbout(answerFor(kind, picked.item), picked.item);
}

function answerFor(
  kind: ArrivalFollowUp,
  item: ArrivalSnapshotItem,
): ArrivalReply | null {
  const name = item.counterpart?.name ?? "They";
  const f = item.facts;
  if (item.availability === "UNAVAILABLE") return unavailable(item);
  switch (kind) {
    case "OPEN": {
      const who = item.counterpart;
      if (who === null) return null;
      const investor = who.kind === "INVESTOR_ORGANISATION";
      // With a thread the chat opens. Without one the messages page would
      // show the overview: say so, and open the relationship instead.
      if (item.hasConversation) {
        return {
          itemKey: item.key,
          text: `Opening your conversation with ${name}.`,
          open: {
            page: investor
              ? "RELATIONSHIP_INVESTOR_MESSAGES"
              : "RELATIONSHIP_COMPANY_MESSAGES",
            id: who.id,
          },
        };
      }
      return {
        itemKey: item.key,
        text: `There's no conversation with ${name} yet: you're not connected, so there is no chat to open. Opening your relationship with ${name} instead.`,
        open: {
          page: investor ? "RELATIONSHIP_INVESTOR" : "RELATIONSHIP_COMPANY",
          id: who.id,
        },
      };
    }
    case "REQUEST": {
      const request = f.request;
      if (request === null) return null;
      const said = f.theirLatestMessage?.text;
      return {
        itemKey: item.key,
        text: `${request.summary}${request.since === null ? "" : ` (since ${when(request.since)})`}.${said == null ? "" : ` Their latest message: "${said}"`}`,
      };
    }
    case "SAID": {
      const m = f.theirLatestMessage;
      return {
        itemKey: item.key,
        text:
          m === null
            ? `${name} hasn't sent a message on your thread.`
            : m.text === null
              ? `${name} sent a ${m.kind.toLowerCase().replace("_", " ")} at ${when(m.sentAt)}.`
              : `${m.senderName} wrote at ${when(m.sentAt)}: "${m.text}"`,
      };
    }
    case "ACCEPTED": {
      const m = f.meeting;
      return {
        itemKey: item.key,
        text:
          m === null
            ? `No call is booked with ${name} yet.`
            : m.booked
              ? `Yes, the call with ${name} is booked for ${when(m.startsAt)}. Capital Q doesn't track a separate accept click, so booked on both calendars is what I can confirm.`
              : `The call with ${name} isn't confirmed: it is ${m.status.toLowerCase()} (${when(m.startsAt)}).`,
      };
    }
  }
}
