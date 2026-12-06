import { describe, expect, it } from "vitest";

import type { QResultBlock } from "@capital-q/contracts";
import type { QAnswerRequest } from "@capital-q/q-runtime";

import { openedRecordOf, withMoveWithAnswer } from "../src/opened-record.js";

/**
 * C10 (live 6 Dec 2026, production ca3e04e8b): "open that one" opened
 * Ledgerfold while the answer described Watchly. The move that goes with
 * the answer now names its record, so the answer's subject is that record.
 */
const LEDGERFOLD = "84b9641f-b618-4fa3-8b35-1d19b1c71d82";
const WATCHLY = "526c2d72-9142-4e48-b106-ee4910f19318";
const open = (id: string): QResultBlock => ({
  kind: "UI_INTENT",
  intent: { kind: "OPEN_RECORD_PAGE", page: "COMPANY", id },
});
const request = { runId: "r" } as unknown as QAnswerRequest;

describe("the record a move with the answer opens", () => {
  it("is the answer's subject, with the move as before", () => {
    const next = withMoveWithAnswer(request, {
      blocks: [open(LEDGERFOLD)],
      opened: "Ledgerfold",
    });
    expect(next.leadBlocks).toEqual([open(LEDGERFOLD)]);
    expect(next.openedRecord).toEqual({
      page: "COMPANY",
      id: LEDGERFOLD,
      name: "Ledgerfold",
    });
  });

  it("a page move (no record) names no subject; earlier lead blocks are kept", () => {
    const page: QResultBlock = {
      kind: "UI_INTENT",
      intent: { kind: "NAVIGATE", destination: "WORK" },
    };
    const next = withMoveWithAnswer(
      { ...request, leadBlocks: [page] },
      { blocks: [page] },
    );
    expect(next.leadBlocks).toEqual([page, page]);
    expect(next.openedRecord).toBeUndefined();
  });

  it("two records opened at once name no one subject", () => {
    expect(
      openedRecordOf({ blocks: [open(LEDGERFOLD), open(WATCHLY)] }),
    ).toBeNull();
  });

  it("a name the move did not say stays unknown (never guessed)", () => {
    expect(openedRecordOf({ blocks: [open(LEDGERFOLD)] })?.name).toBeNull();
  });
});
