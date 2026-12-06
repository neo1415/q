import { describe, expect, it } from "vitest";

import {
  documentNamedExactly,
  documentShortcutOf,
} from "../src/document-shortcut.js";
import { resolveFastNavigation } from "../src/fast-navigation.js";
import { documentAskOf, type DocumentAsk } from "../src/instant-request.js";

/**
 * Audit 2026-11-13 item 1, documents by name (Lane 7): code opens a
 * document before the turn reader only for one short sentence with a go or
 * show verb and a document named by its exact title or type that the
 * person may open; everything else is the reader's.
 */
const TERM_SHEET = "6a1f7e2a-0c1d-4b5e-9a7f-2b3c4d5e6f71";

/** A data room whose tool matches by meaning, as open_company_document does. */
function fastWith(title: string) {
  const asked: DocumentAsk[] = [];
  const resolve = (text: string) =>
    resolveFastNavigation({
      text,
      side: "INVESTOR",
      counterpartNames: () => Promise.resolve([]),
      open: () => Promise.resolve(null),
      openDocument: (ask) => {
        asked.push(ask);
        // The exactness rule the Q API applies to what the tools found.
        return Promise.resolve(
          documentNamedExactly(ask.document, { title })
            ? {
                kind: "OPEN_RECORD_PAGE" as const,
                page: "DATA_ROOM_DOCUMENT" as const,
                id: TERM_SHEET,
                title,
              }
            : null,
        );
      },
    });
  return { resolve, asked };
}

describe("the closed-set document shortcut", () => {
  for (const said of [
    "open the term sheet",
    "show me Halyard's term sheet",
    "pull up the cap table",
    "bring up the certificate of incorporation",
    "can you open the term sheet please",
    "um open the uh term sheet",
  ]) {
    it(`"${said}" is the shortcut's shape`, () => {
      expect(documentShortcutOf(said)).not.toBeNull();
    });
  }

  for (const [said, why] of [
    ["what does the term sheet say about the valuation?", "a question"],
    ["critique Halyard's investment memo", "a critique, no go or show verb"],
    ["compare the term sheet with the cap table", "a comparison"],
    [
      "open the term sheet and tell me what the liquidation preference is",
      "longer than 60 characters",
    ],
    ["open the term sheet. Then the cap table.", "two sentences"],
    ["don't open the term sheet", "a negation"],
    ["open the term sheet, no wait, the memo", "taken back"],
    ["read the term sheet", "read is not a go or show verb"],
    ["ouvre le term sheet de Halyard", "French: read by meaning"],
    ["abre el term sheet de Halyard", "Spanish: read by meaning"],
    ["open that one", "a follow-up pointer: the reading binds it"],
    ["open my documents", "a page, not a document"],
  ] as const) {
    it(`"${said}" goes to the reader (${why})`, () => {
      expect(documentShortcutOf(said)).toBeNull();
    });
  }

  it("the parser beside it is unchanged (the reader's fallback and other lanes)", () => {
    expect(
      documentAskOf(
        "open the term sheet and tell me what the liquidation preference is",
      ),
    ).toEqual({
      document: "term sheet and tell me what the liquidation preference is",
      company: null,
    });
    expect(documentAskOf("show me Halyard's term sheet")).toEqual({
      document: "term sheet",
      company: "Halyard",
    });
  });
});

describe("exact title or type", () => {
  it("the title, a run of whole words in it, or the type", () => {
    expect(
      documentNamedExactly("term sheet", {
        title: "Halyard Term Sheet v3.pdf",
      }),
    ).toBe(true);
    expect(
      documentNamedExactly("certificate of incorporation", {
        title: "CAC Certificate of Incorporation",
      }),
    ).toBe(true);
    expect(
      documentNamedExactly("pitch deck", { title: "Seed", type: "PITCH_DECK" }),
    ).toBe(true);
    expect(
      documentNamedExactly("Mémo d'investissement", {
        title: "memo d investissement",
      }),
    ).toBe(true);
  });

  it("a near name, part of a word or extra words is not", () => {
    expect(
      documentNamedExactly("incorporation document", {
        title: "Certificate of incorporation",
      }),
    ).toBe(false);
    expect(documentNamedExactly("term", { title: "Terms of service" })).toBe(
      false,
    );
    expect(
      documentNamedExactly("term sheet and summarise it", {
        title: "Halyard term sheet",
      }),
    ).toBe(false);
    expect(documentNamedExactly("", { title: "Anything" })).toBe(false);
    expect(documentNamedExactly("memo", { title: null, type: null })).toBe(
      false,
    );
  });
});

describe("the fast path with documents", () => {
  it("opens the exact title at once", async () => {
    const { resolve } = fastWith("Halyard term sheet v3.pdf");
    expect(await resolve("open the term sheet")).toMatchObject({
      kind: "NAVIGATE",
      intent: { page: "DATA_ROOM_DOCUMENT", id: TERM_SHEET },
    });
  });

  it("a short two-part turn reaches the tools but opens nothing: its words are not a title", async () => {
    const { resolve } = fastWith("Halyard term sheet v3.pdf");
    expect(await resolve("open the term sheet and summarise it")).toEqual({
      kind: "LEAVE_TO_Q",
    });
  });

  it("a document Q cannot find, and every turn the reader owns, is left to Q", async () => {
    const { resolve, asked } = fastWith("Halyard term sheet v3.pdf");
    expect(await resolve("open the board minutes")).toEqual({
      kind: "LEAVE_TO_Q",
    });
    for (const said of [
      "what does the term sheet say about the valuation?",
      "don't open the term sheet",
      "ouvre le term sheet de Halyard",
      "open the term sheet and tell me what the liquidation preference is",
    ]) {
      expect(await resolve(said)).toEqual({ kind: "LEAVE_TO_Q" });
    }
    // Only the shortcut-shaped asks reached the document tools.
    expect(asked.map((one) => one.document)).toEqual(["board minutes"]);
  });
});
