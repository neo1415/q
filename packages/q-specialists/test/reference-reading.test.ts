import { describe, expect, it } from "vitest";

import type { QPageManifest, QResultBlock } from "@capital-q/contracts";
import type {
  QConversationMessage,
  QConversationState,
  QLedgerEntity,
} from "@capital-q/q-runtime";

import {
  handOverSubjectPointed,
  pointedAt,
  withResolution,
} from "../src/answer-offers.js";
import { bindReferences } from "../src/reference-binding.js";
import {
  codeBindingStands,
  followUpFieldsOfReading,
  readerHintOf,
} from "../src/reference-reading.js";

/**
 * Audit 2026-11-13 item 13 (owner C10: no keyword routing): what the
 * turn's pointing words mean is the reading's (`references`,
 * `reference.shown`, `fromShown`). Code's own binding of the words runs
 * only when the turn was not read, or to resolve a place in a list the
 * reading pointed at. Deterministic; code asserts.
 */

const KORA = "22222222-2222-4222-8222-000000000003";
const AJOPOT = "22222222-2222-4222-8222-000000000001";
const TENSORGATE = "22222222-2222-4222-8222-000000000002";
const HALYARD = "11111111-1111-4111-8111-000000000001";
const SAVANNA = "11111111-1111-4111-8111-000000000002";

let seq = 0;
function message(
  role: "USER" | "Q",
  content: string,
  blocks?: readonly QResultBlock[],
): QConversationMessage {
  seq += 1;
  return {
    id: `00000000-0000-4000-8000-${String(seq).padStart(12, "0")}`,
    tenantId: "t",
    conversationId: "c",
    runId: `r${String(seq)}`,
    role,
    content,
    contentType: "TEXT",
    // A fixed time: no test reads the real clock.
    createdAt: "2026-12-05T10:00:00.000Z",
    ...(blocks === undefined ? {} : { blocks }),
  } as unknown as QConversationMessage;
}

const cards: QResultBlock = {
  kind: "ANSWER_CARDS",
  title: "Closest to your mandate",
  cards: [
    ["Ajopot", AJOPOT],
    ["Tensorgate", TENSORGATE],
    ["Kora", KORA],
  ].map(([name, id]) => ({
    name: name ?? "",
    subject: { kind: "COMPANY", companyId: id ?? "" },
    facts: [],
  })),
} as unknown as QResultBlock;

/** Q listed three companies, then opened Kora (the focus). */
const history: QConversationMessage[] = [
  message("USER", "who fits my mandate?"),
  message("Q", "Three fit.", [cards]),
  message("USER", "open Kora"),
  message("Q", "Opening Kora.", [
    {
      kind: "UI_INTENT",
      intent: { kind: "OPEN_RECORD_PAGE", page: "COMPANY", id: KORA },
    },
  ]),
];

/** Discover's investor list, in view. */
const page: QPageManifest = {
  v: 2,
  seq: 1,
  tab: "find",
  inView: ["investors"],
  sections: [
    {
      id: "investors",
      kind: "INVESTOR_LIST",
      refs: [HALYARD, SAVANNA].map((id) => ({
        kind: "INVESTOR_ORGANISATION" as const,
        id,
      })),
      visible: [HALYARD, SAVANNA].map((id) => ({
        kind: "INVESTOR_ORGANISATION" as const,
        id,
      })),
      total: 2,
    },
  ],
  dialogs: [],
};

const entity = (
  ref: string,
  name: string,
  id: string | null,
): QLedgerEntity => ({
  ref,
  kind: "COMPANY",
  id,
  name,
  firstTurn: 1,
  lastTurn: 2,
  via: ["CARD"],
  of: null,
  value: null,
});

const state: QConversationState = {
  conversationId: "c",
  tenantId: "t",
  userId: "u",
  ledger: {
    entities: [
      entity("E1", "Ajopot", AJOPOT),
      entity("E2", "Tensorgate", TENSORGATE),
      entity("E3", "Kora", KORA),
    ],
    lists: [{ ref: "L1", turn: 2, via: "Q_ANSWER", items: ["E1", "E2", "E3"] }],
  },
  openThreads: [],
  throughMessageAt: null,
  throughMessageId: null,
  messagesFolded: 4,
  builderVersion: "ledger-v1",
  version: 1,
};

type Ref = {
  phrase: string;
  entityIds: string[];
  confidence: "HIGH" | "MEDIUM" | "LOW";
  named?: { name: string; kind: "COMPANY" } | null;
};
const ref = (phrase: string, entityIds: string[] = []): Ref => ({
  phrase,
  entityIds,
  confidence: "HIGH",
});
const reading = (
  references: Ref[],
  extra: { shown?: number | null; wantsFresh?: boolean | null } = {},
) => ({
  references,
  reference: extra.shown === undefined ? null : { shown: extra.shown ?? null },
  fromShown: null,
  ...(extra.wantsFresh === undefined ? {} : { wantsFresh: extra.wantsFresh }),
});
const bound = (references: Ref[]) => bindReferences(references, state);

describe("code's binding of pointing words, beside the reading", () => {
  it("no reading: the words decide, unchanged (a pronoun to the focus)", () => {
    const pointed = pointedAt("book a meeting with him", history, null);
    expect(pointed?.ask?.kind).toBe("COUNTERPART");
    expect(codeBindingStands(null, pointed, null)).toBe(true);
    expect(handOverSubjectPointed(pointed)).toEqual({
      kind: "COMPANY",
      companyId: KORA,
    });
    // An older reading that does not speak to references: the same.
    expect(codeBindingStands({ reference: null }, pointed, null)).toBe(true);
  });

  it("a pronoun the reading bound elsewhere: the reading's binding, not code's guess", () => {
    const pointed = pointedAt("book a meeting with him", history, null);
    const read = reading([ref("him", ["E2"])]);
    expect(codeBindingStands(read, pointed, bound(read.references))).toBe(
      false,
    );
  });

  it("negative: a reading with no pointing words drops code's pronoun guess", () => {
    for (const said of [
      "set up a call with them next week",
      "go back to what we were discussing before",
      "compare those two",
    ]) {
      const pointed = pointedAt(said, history, null);
      expect(pointed).not.toBeNull();
      expect(codeBindingStands(reading([]), pointed, bound([]))).toBe(false);
    }
  });

  it("a pronoun bound to their page stands only for a phrase the reading could not bind", () => {
    const here: QPageManifest = {
      ...page,
      focus: { kind: "COMPANY", id: KORA },
    };
    const pointed = pointedAt("is this company a fit?", history, here);
    expect(pointed?.resolved).toMatchObject({ kind: "ONE", via: "PAGE" });
    const open = reading([ref("this company")]);
    expect(codeBindingStands(open, pointed, bound(open.references))).toBe(true);
    expect(codeBindingStands(reading([]), pointed, bound([]))).toBe(false);
  });

  it("a place in a list stands where the reading pointed at it", () => {
    const pointed = pointedAt("open the second one", [], page);
    expect(pointed?.resolved).toMatchObject({ kind: "ONE", via: "PAGE" });
    // A numbered place in SHOWN, or a pointing phrase it could not bind.
    expect(codeBindingStands(reading([], { shown: 2 }), pointed, null)).toBe(
      true,
    );
    const open = reading([ref("the second one")]);
    expect(codeBindingStands(open, pointed, bound(open.references))).toBe(true);
    // Negative: the word alone, with no place in the reading.
    expect(codeBindingStands(reading([]), pointed, bound([]))).toBe(false);
  });

  it("a place the reading bound itself stands only when it is the same record", () => {
    const pointed = pointedAt("what about the second one?", history, null);
    expect(pointed?.resolved).toMatchObject({ kind: "ONE", via: "Q_ANSWER" });
    const same = reading([ref("the second one", ["E2"])]);
    expect(codeBindingStands(same, pointed, bound(same.references))).toBe(true);
    const other = reading([ref("the second one", ["E3"])]);
    expect(codeBindingStands(other, pointed, bound(other.references))).toBe(
      false,
    );
  });

  it("French, Spanish and spoken pointing the words never parse: nothing of code's stands", () => {
    for (const said of [
      "et la deuxième, elle en est où ?",
      "¿y la segunda qué tal?",
      "uh yeah the uh one in the middle, how's it doing",
    ]) {
      const pointed = pointedAt(said, history, null);
      expect(
        codeBindingStands(reading([ref(said, ["E2"])]), pointed, null),
      ).toBe(false);
    }
  });

  it("the reader is told code's places and page bindings, never a focus guess", () => {
    const him = pointedAt("book a meeting with him", history, null);
    expect(readerHintOf(him)).toBeNull();
    expect(withResolution("[Q context] last: shown cards", him)).toBe(
      "[Q context] last: shown cards",
    );
    const second = pointedAt("open the second one", [], page);
    expect(readerHintOf(second)).toBe(second);
    expect(withResolution(null, second)).toContain("RESOLVED");
  });
});

describe("the reading's follow-up fields for the answer", () => {
  it("not read: nothing, so the words decide downstream", () => {
    expect(followUpFieldsOfReading(null, null)).toEqual({});
  });

  it("wantsFresh: the reading's true and false; its null is false; absent is absent", () => {
    expect(
      followUpFieldsOfReading(reading([], { wantsFresh: true }), null),
    ).toMatchObject({ wantsFresh: true });
    expect(
      followUpFieldsOfReading(reading([], { wantsFresh: null }), null),
    ).toMatchObject({ wantsFresh: false });
    expect(followUpFieldsOfReading(reading([]), null)).not.toHaveProperty(
      "wantsFresh",
    );
  });

  it("the names the reading's references bound, in a follow-up", () => {
    const read = reading([ref("their round", ["E3"])]);
    expect(followUpFieldsOfReading(read, bound(read.references))).toMatchObject(
      {
        referenceReading: { pointsBack: true, names: ["Kora"] },
      },
    );
    // A ref outside the ledger is refused: no name, never a guess.
    const outside = reading([ref("them", ["E9"])]);
    expect(
      followUpFieldsOfReading(outside, bound(outside.references)),
    ).toMatchObject({ referenceReading: { pointsBack: true, names: [] } });
    expect(followUpFieldsOfReading(reading([]), bound([]))).toMatchObject({
      referenceReading: { pointsBack: false, names: [] },
    });
  });
});
