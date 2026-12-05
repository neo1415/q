import { describe, expect, it } from "vitest";

import type { QRecordPage } from "@capital-q/contracts";

import {
  resolveFastNavigation,
  resolveNamedRecord,
  type OpenRecordIntent,
} from "../src/fast-navigation.js";
import { misheardOwnCounterpart } from "../src/named-record-request.js";
import { asksToGo, wordsNamePage } from "../src/page-request.js";

/**
 * RECOVERY-2026-10 (C, founder 2026-10-09: "stupid fast"): the code-only
 * reader the screen moves on before Q answers. Only one plain target moves;
 * a name that means several, an unknown name, or words taken back are left
 * to Q's answer, which asks.
 */

const SHIFTWELL = "5f1f7e2a-0c1d-4b5e-9a7f-2b3c4d5e6f70";

function reader(names: readonly string[], known: readonly string[] = names) {
  const opened: { page: QRecordPage; name: string }[] = [];
  return {
    opened,
    input: (text: string) => ({
      text,
      side: "INVESTOR" as const,
      counterpartNames: () => Promise.resolve(names),
      open: (page: QRecordPage, name: string) => {
        opened.push({ page, name });
        const intent: OpenRecordIntent | null = known.includes(name)
          ? { kind: "OPEN_RECORD_PAGE", page, id: SHIFTWELL }
          : null;
        return Promise.resolve(intent);
      },
    }),
  };
}

describe("resolveFastNavigation", () => {
  it("moves on a page named plainly, with no record lookup", async () => {
    const { input, opened } = reader(["Shiftwell"]);
    const decided = await resolveFastNavigation(input("open discover"));
    expect(decided).toEqual({
      kind: "NAVIGATE",
      intent: { kind: "NAVIGATE", destination: "DISCOVER" },
    });
    expect(opened).toEqual([]);
  });

  // N1: "show me my pipeline" is answered where they are, with the page
  // offered; the screen never moves before Q says what is in it.
  it("leaves 'show me my pipeline' to Q, and moves on 'take me to' it", async () => {
    const { input } = reader([]);
    expect(
      await resolveFastNavigation(input("Show me my investor pipeline")),
    ).toEqual({ kind: "LEAVE_TO_Q" });
    expect(
      await resolveFastNavigation(input("take me to my pipeline")),
    ).toEqual({
      kind: "NAVIGATE",
      intent: { kind: "NAVIGATE", destination: "CRM_PIPELINE" },
    });
  });

  it("moves on settings by section", async () => {
    const { input } = reader([]);
    const decided = await resolveFastNavigation(input("open privacy settings"));
    expect(decided).toEqual({
      kind: "NAVIGATE",
      intent: { kind: "OPEN_SETTINGS", section: "privacy" },
    });
  });

  it("moves to their own relationship by name, through open_page", async () => {
    const { input, opened } = reader(["Shiftwell", "Ledgerfold"]);
    const decided = await resolveFastNavigation(
      input("Take me to Shiftwell relationship"),
    );
    expect(decided).toEqual({
      kind: "NAVIGATE",
      intent: {
        kind: "OPEN_RECORD_PAGE",
        page: "RELATIONSHIP_COMPANY",
        id: SHIFTWELL,
      },
    });
    expect(opened[0]).toEqual({
      page: "RELATIONSHIP_COMPANY",
      name: "Shiftwell",
    });
  });

  it("moves to the data room the sentence names", async () => {
    const { input } = reader(["Shiftwell"]);
    const decided = await resolveFastNavigation(
      input("Show me the data room for Shiftwell"),
    );
    expect(decided.kind === "NAVIGATE" && decided.intent).toMatchObject({
      kind: "OPEN_RECORD_PAGE",
      page: "COMPANY_DATA_ROOM",
    });
  });

  it("leaves a name that means several to Q, which asks", async () => {
    const { input, opened } = reader(["Shiftwell Labs", "Shiftwell Health"]);
    const decided = await resolveFastNavigation(input("Open Shiftwell"));
    expect(decided).toEqual({ kind: "LEAVE_TO_Q" });
    expect(opened).toEqual([]);
  });

  it("leaves an unknown name to Q", async () => {
    const { input } = reader(["Shiftwell"], []);
    const decided = await resolveFastNavigation(
      input("Take me to Nowhereco relationship"),
    );
    expect(decided).toEqual({ kind: "LEAVE_TO_Q" });
  });

  it.each([
    "open discover no wait",
    "Open Discover, no, actually never mind",
    "Open Discover... sorry, wait",
    "don't open discover",
    "never mind, open relationships",
    "Open Shiftwell -- hold on",
  ])("never moves on words taken back: %s", async (text) => {
    const { input, opened } = reader(["Shiftwell"]);
    expect(await resolveFastNavigation(input(text))).toEqual({
      kind: "LEAVE_TO_Q",
    });
    expect(opened).toEqual([]);
  });

  it.each([
    "Open Discover, no, actually Rehearsals",
    "Open Discover... sorry, Rehearsals",
    "Not Discover, Rehearsals",
    "Okay, take me to Discover. No, actually, rehearsals.",
    "open discover, i mean rehearsals",
  ])(
    "a self-correction moves only to the LAST page named: %s",
    async (text) => {
      const { input, opened } = reader(["Shiftwell"]);
      expect(await resolveFastNavigation(input(text))).toEqual({
        kind: "NAVIGATE",
        intent: { kind: "NAVIGATE", destination: "REHEARSALS" },
      });
      expect(opened).toEqual([]);
    },
  );

  it("a self-correction to a record opens that record, never the page first named", async () => {
    const { input, opened } = reader(["Shiftwell"]);
    const decided = await resolveFastNavigation(
      input("Open Discover, no, actually Shiftwell relationship"),
    );
    expect(decided).toEqual({
      kind: "NAVIGATE",
      intent: {
        kind: "OPEN_RECORD_PAGE",
        page: "RELATIONSHIP_COMPANY",
        id: SHIFTWELL,
      },
    });
    expect(opened.map((o) => o.name)).toEqual(["Shiftwell"]);
  });

  it("open discover... actually, open settings: Settings", async () => {
    const { input } = reader([]);
    const decided = await resolveFastNavigation(
      input("open discover... actually, open privacy settings"),
    );
    expect(decided).toEqual({
      kind: "NAVIGATE",
      intent: { kind: "OPEN_SETTINGS", section: "privacy" },
    });
  });

  it("leaves a question that is not a move to Q", async () => {
    const { input } = reader(["Shiftwell"]);
    expect(
      await resolveFastNavigation(input("What is Shiftwell's burn rate?")),
    ).toEqual({ kind: "LEAVE_TO_Q" });
    expect(await resolveFastNavigation(input("   "))).toEqual({
      kind: "LEAVE_TO_Q",
    });
  });
});

/**
 * GPT-Live transcripts, as the live line delivered them (2026-10-09): a
 * spoken lead-in, lower-case names, closing punctuation.
 */
describe("resolveFastNavigation reads GPT-Live-shaped transcripts", () => {
  const OWN = ["Halyard Security", "Ledgerfold"];

  it.each([
    ["Okay, open discover.", "DISCOVER"],
    ["Um, so take me to my relationships.", "RELATIONSHIPS"],
    ["Alright. Open discover", "DISCOVER"],
    ["okay open settings", "SETTINGS"],
  ])("a page after a lead-in: %s", async (text, destination) => {
    const { input } = reader(OWN);
    expect(await resolveFastNavigation(input(text))).toEqual({
      kind: "NAVIGATE",
      intent: { kind: "NAVIGATE", destination },
    });
  });

  it.each([
    "open halyard security.",
    "Okay, open Halyard Security.",
    "take me to halyard",
    "Um, take me to Halyard.",
    "bring up halyard security's deck",
  ])("their own record, any casing: %s", async (text) => {
    const { input, opened } = reader(OWN, ["Halyard Security"]);
    const decided = await resolveFastNavigation(input(text));
    expect(decided.kind).toBe("NAVIGATE");
    expect(opened[0]?.name).toBe("Halyard Security");
  });

  // Audit 2026-11-13 item 1: a show verb with only the company named can
  // as well ask about it; the reading decides, nothing moves early.
  it.each(["bring up halyard security", "show me Halyard Security"])(
    "a show verb naming only the company is read, not moved: %s",
    async (text) => {
      const { input, opened } = reader(OWN, ["Halyard Security"]);
      expect(await resolveFastNavigation(input(text))).toEqual({
        kind: "LEAVE_TO_Q",
      });
      expect(opened).toEqual([]);
    },
  );

  it("a lower-case name that is none of theirs is never opened early", async () => {
    const { input, opened } = reader(OWN, ["Halyard Security"]);
    expect(await resolveFastNavigation(input("open acme widgets"))).toEqual({
      kind: "LEAVE_TO_Q",
    });
    expect(opened).toEqual([]);
  });

  it("a fragment names nothing", async () => {
    const { input, opened } = reader(OWN);
    expect(await resolveFastNavigation(input("Open."))).toEqual({
      kind: "LEAVE_TO_Q",
    });
    expect(opened).toEqual([]);
  });
});

/** Live GPT-Live 2026-10-09 14:35-14:47 (Zino), the exact transcript strings. */
describe("live 2026-10-09 transcript strings", () => {
  const OWN = ["Tensorgate", "Ledgerfold"];

  it.each([
    "I can't really see anything, so you're not I guess that's fi",
    "So no, no, you're alright. I'm on Tensorgate's page, but I",
    "Is there a Tensorgate rehearsal here I can open",
    "Take me to the relationship where I can review it then",
  ])("never moves and quotes nothing: %s", async (text) => {
    const { input, opened } = reader(OWN, ["Tensorgate"]);
    expect(await resolveFastNavigation(input(text))).toEqual({
      kind: "LEAVE_TO_Q",
    });
    expect(
      await resolveNamedRecord({ ...input(text), side: "INVESTOR" }),
    ).toBeNull();
    expect(opened).toEqual([]);
  });

  it.each([
    "Open Tensor Gate",
    "open tensor gate.",
    "Okay, take me to Tensor Gate.",
  ])("'Tensor Gate' is their Tensorgate: %s", async (text) => {
    const { input, opened } = reader(OWN, ["Tensorgate"]);
    expect((await resolveFastNavigation(input(text))).kind).toBe("NAVIGATE");
    expect(opened[0]?.name).toBe("Tensorgate");
  });

  // Audit 2026-11-13 item 1: a garbled transcript longer than the shortcut
  // is the reading's (heardAs hears it cleaned, and the lane runs again on
  // the clean words); short words still open the deck tab by code.
  it("the deck tab inside a garbled transcript is Tensorgate's deck", async () => {
    const { input, opened } = reader(OWN, ["Tensorgate"]);
    const garbled =
      "Show me the pitch deck tab for that Yes Tensor gate Tensor gate";
    expect(
      await resolveNamedRecord({ ...input(garbled), side: "INVESTOR" }),
    ).toBeNull();
    expect(opened).toEqual([]);
    const decided = await resolveNamedRecord({
      ...input("Show me the pitch deck tab for Tensor gate"),
      side: "INVESTOR",
    });
    expect(decided?.kind).toBe("OPEN");
    expect(opened[0]?.name).toBe("Tensorgate");
  });

  it("a real name that is none of theirs still gets one truthful line", async () => {
    const { input } = reader(OWN, []);
    const decided = await resolveNamedRecord({
      ...input("Open Nonexistent Holdings"),
      side: "INVESTOR",
    });
    expect(decided?.kind).toBe("ASK");
  });
});

describe("wordsNamePage", () => {
  it.each([
    ["open discover", "DISCOVER", true],
    ["Okay, let me do a quick rehearsal with these people", "REHEARSALS", true],
    ["don't open discover", "DISCOVER", false],
    ["I'm on the discover page", "DISCOVER", false],
    ["Is there a Tensorgate rehearsal here I can open", "RELATIONSHIPS", false],
    ["Can you pitch Capital Q to me?", "Q_PITCH", true],
    ["Could you walk me through what Capital Q is?", "Q_PITCH", true],
    ["Give me a tour of this platform", "Q_PITCH", true],
    ["open q pitch", "Q_PITCH", true],
    ["Don't pitch Capital Q to me", "Q_PITCH", false],
    ["Can you pitch Capital Q to me?", "DISCOVER", false],
    ["Show me the pipeline", "Q_PITCH", false],
    ["Peux-tu me présenter Capital Q ?", "Q_PITCH", true],
    ["Explícame Capital Q", "Q_PITCH", true],
    ["Kannst du mir Capital Q vorstellen?", "Q_PITCH", true],
    ["Nieleze Capital Q", "Q_PITCH", true],
    ["What can you do?", "Q_PITCH", true],
    ["Que peux-tu faire ?", "Q_PITCH", true],
    ["Ne me présente pas Capital Q", "Q_PITCH", false],
    ["I'm on Capital Q's profile", "Q_PITCH", false],
    ["How do I improve my pitch deck?", "Q_PITCH", false],
    // F5 (owner live test 7 Nov): someone else's page word is never the
    // person's own page. It is that subject's record, or Q's to decide.
    ["okay take me tensorgates profile", "PROFILE", false],
    ["take me to Tensorgate's profile", "PROFILE", false],
    ["take me to Tensor Gates’ profile", "PROFILE", false],
    ["can i see their profile", "PROFILE", false],
    ["show me his profile", "PROFILE", false],
    ["open my profile", "PROFILE", true],
    ["take me to my profile", "PROFILE", true],
    ["open the profile page", "PROFILE", true],
    ["profile please", "PROFILE", true],
    ["show me our pipeline", "CRM_PIPELINE", true],
  ] as const)("%s / %s -> %s", (text, destination, expected) => {
    expect(wordsNamePage(text, { kind: "DESTINATION", destination })).toBe(
      expected,
    );
  });

  it("asksToGo reads only sentences that ask to go somewhere", () => {
    expect(asksToGo("Okay, open Tensor Gate.")).toBe(true);
    expect(asksToGo("I can't really see anything, so you're not")).toBe(false);
    expect(asksToGo("So no, no, you're alright.")).toBe(false);
  });
});

describe("W3: romanised and Arabic-world names within their own set", () => {
  const OWN = [
    "Shadi Qishta",
    "Muhannad Taslaq",
    "QInvest LLC",
    "AlRayan Investment",
    "Al Rayan Bank",
  ];

  it("alternate romanisations reach the one own record", () => {
    expect(misheardOwnCounterpart("Shady Kishta", OWN)).toBe("Shadi Qishta");
    expect(misheardOwnCounterpart("Mohannad Taslak", OWN)).toBe(
      "Muhannad Taslaq",
    );
    expect(misheardOwnCounterpart("Al Rayan Investments", OWN)).toBe(
      "AlRayan Investment",
    );
  });

  it("a bank is not the investment arm, and a bare first name guesses nothing", () => {
    expect(misheardOwnCounterpart("Al Rayan Bank", OWN)).not.toBe(
      "AlRayan Investment",
    );
    expect(misheardOwnCounterpart("Shadi", OWN)).toBeNull();
    expect(misheardOwnCounterpart("Shadi Karam", OWN)).toBeNull();
  });
});

describe("R3: a misheard name, matched only within their own set", () => {
  const OWN = ["Tensorgate", "Shiftwell", "Clearwater Assurance", "Ledgerfold"];

  it("TensorFlow -> their Tensorgate (hosted 2026-10-09), moved at once", async () => {
    const { input, opened } = reader(OWN);
    const decided = await resolveFastNavigation(input("Open TensorFlow"));
    expect(decided).toMatchObject({
      kind: "NAVIGATE",
      intent: { kind: "OPEN_RECORD_PAGE" },
    });
    // Opened by their own name. What was heard is checked once for a
    // different record bearing it (J6, Ledgerline); none here.
    expect(opened.map((one) => one.name)).toEqual(["Tensorgate", "TensorFlow"]);
  });

  it("caught by stem when the name scorer finds nothing (a long list of theirs)", () => {
    expect(misheardOwnCounterpart("TensorFlow", OWN)).toBe("Tensorgate");
  });

  it("the same sounds spelt differently", () => {
    expect(misheardOwnCounterpart("Shyftwel", OWN)).toBe("Shiftwell");
  });

  it("never outside their set: a name none of theirs resembles stays unknown", async () => {
    expect(misheardOwnCounterpart("Halcyon Robotics", OWN)).toBeNull();
    const { input, opened } = reader(OWN);
    const decided = await resolveFastNavigation(input("Open TensorFlow"));
    expect(decided.kind).toBe("NAVIGATE");
    // Without Tensorgate among theirs, nothing is matched or guessed.
    const other = reader(["Shiftwell", "Ledgerfold"]);
    expect(await resolveFastNavigation(other.input("Open TensorFlow"))).toEqual(
      { kind: "LEAVE_TO_Q" },
    );
    expect(other.opened.map((one) => one.name)).not.toContain("Tensorgate");
    expect(opened).toHaveLength(2);
  });

  it("two of theirs it could mean: no guess (Q's answer asks)", async () => {
    const both = ["Tensorgate", "Tensorline"];
    expect(misheardOwnCounterpart("TensorFlow", both)).toBeNull();
    const { input } = reader(both);
    expect(await resolveFastNavigation(input("Open TensorFlow"))).toEqual({
      kind: "LEAVE_TO_Q",
    });
  });

  it("a short or weak stem is not enough", () => {
    expect(misheardOwnCounterpart("Tens", OWN)).toBeNull();
    // "Ledger" is 6 letters but under half of "Ledgerfold Partners Group".
    expect(
      misheardOwnCounterpart("Ledgerline", ["Ledgerfold Partners Group"]),
    ).toBeNull();
  });
});

describe("acceptance 2026-11-04 J6: an exact name wins over a close one of theirs", () => {
  const LEDGERLINE = "6a1f7e2a-0c1d-4b5e-9a7f-2b3c4d5e6f71";
  const LEDGERFOLD = "84b9641f-b618-4fa3-8b35-1d19b1c71d82";
  const ids: Readonly<Record<string, string>> = {
    Ledgerline: LEDGERLINE,
    Ledgerfold: LEDGERFOLD,
  };
  // Ledgerfold is one of their relationships; Ledgerline is a network
  // record they may open (open_page's own exact-first name match).
  function network(visible: readonly string[]) {
    const opened: string[] = [];
    return {
      opened,
      input: (text: string) => ({
        text,
        side: "INVESTOR" as const,
        counterpartNames: () => Promise.resolve(["Ledgerfold", "Shiftwell"]),
        open: (
          page: QRecordPage,
          name: string,
        ): Promise<OpenRecordIntent | null> => {
          opened.push(name);
          const hit = visible.find(
            (one) => one.toLowerCase() === name.toLowerCase(),
          );
          const id = hit === undefined ? undefined : ids[hit];
          return Promise.resolve(
            id === undefined
              ? null
              : { kind: "OPEN_RECORD_PAGE" as const, page, id },
          );
        },
      }),
    };
  }

  it("'Show me Ledgerline's pitch video' opens Ledgerline, never Ledgerfold", async () => {
    const { input } = network(["Ledgerline", "Ledgerfold"]);
    const resolved = await resolveNamedRecord(
      input("Show me Ledgerline's pitch video"),
    );
    expect(resolved).toMatchObject({
      kind: "OPEN",
      intent: { id: LEDGERLINE },
      own: false,
    });
    expect(resolved?.said).toContain("Ledgerline");
    expect(resolved?.said).not.toContain("Ledgerfold");
    const fast = await resolveFastNavigation(
      input("Show me Ledgerline's pitch video"),
    );
    expect(fast).toMatchObject({ intent: { id: LEDGERLINE } });
  });

  it("their own exact name still opens directly", async () => {
    const { input } = network(["Ledgerline", "Ledgerfold"]);
    const resolved = await resolveNamedRecord(
      input("Show me Ledgerfold's pitch video"),
    );
    expect(resolved).toMatchObject({
      kind: "OPEN",
      intent: { id: LEDGERFOLD },
    });
  });
});

describe("Q-NAV: organisation screens by name, by the sidebar's rule", () => {
  const ask = (
    text: string,
    role: "OWNER" | "ADMIN" | "MEMBER" | null | undefined,
  ) =>
    resolveFastNavigation({
      ...reader([]).input(text),
      ...(role === undefined
        ? {}
        : { organisationRole: () => Promise.resolve(role) }),
    });
  const to = (destination: string) => ({
    kind: "NAVIGATE",
    intent: { kind: "NAVIGATE", destination },
  });

  it("an admin is taken to import, the organisation and its sections", async () => {
    expect(await ask("take me to import", "ADMIN")).toEqual(
      to("PIPELINE_IMPORT"),
    );
    expect(await ask("open my organisation settings", "OWNER")).toEqual(
      to("ORGANISATION"),
    );
    expect(await ask("open the organisation roles", "ADMIN")).toEqual(
      to("ORGANISATION_ROLES"),
    );
  });

  it("a member is taken to the organisation but never to import", async () => {
    expect(await ask("open my organisation settings", "MEMBER")).toEqual(
      to("ORGANISATION"),
    );
    expect(await ask("take me to import", "MEMBER")).toEqual({
      kind: "LEAVE_TO_Q",
    });
    expect(await ask("open the organisation import", "MEMBER")).toEqual({
      kind: "LEAVE_TO_Q",
    });
  });

  it("no organisation, or no role read, opens none of them by code", async () => {
    expect(await ask("open my organisation settings", null)).toEqual({
      kind: "LEAVE_TO_Q",
    });
    expect(await ask("take me to import", undefined)).toEqual({
      kind: "LEAVE_TO_Q",
    });
  });

  it("the plan and the team are Settings sections for everyone", async () => {
    expect(await ask("show my plan", "MEMBER")).toEqual({
      kind: "NAVIGATE",
      intent: { kind: "OPEN_SETTINGS", section: "plan" },
    });
  });
});
