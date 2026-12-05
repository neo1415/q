/**
 * Team-invitation reading eval (live 2026-12-05, production 094fd8878:
 * "how do I invite a colleague to Capital Q?" answered "I can't"; owner
 * C10: no keyword routing). Unseen paraphrases, spoken and non-English
 * asks, a follow-up and negatives for one field of one reading:
 *
 * - TURN_READER v102 `productHelp` ({ topic TEAM_INVITE, invitee { emails,
 *   role MEMBER | ADMIN | OTHER | null } | null } or null).
 *
 * Graded by code (test/team-invite-reading.live.test.ts), never by a
 * model. Prepared, not yet run live. Fictional people and addresses only;
 * none of these phrasings is in the reader's prompt.
 *
 * `wordRule` records what the no-reading fallback (teamInviteAskOfWords)
 * decides for the same words, so a run shows what the reading adds.
 */

export type InviteeRoleValue = "MEMBER" | "ADMIN" | "OTHER";

export type TeamInviteTurn = {
  readonly role: "USER" | "Q";
  readonly text: string;
};

export type TeamInviteExpected = {
  readonly topic: "TEAM_INVITE";
  readonly invitee: {
    readonly emails: readonly string[];
    readonly role: InviteeRoleValue | null;
  } | null;
} | null;

export type TeamInviteCase = {
  readonly id: string;
  readonly side: "INVESTOR" | "FOUNDER";
  readonly said: string;
  readonly modality: "TEXT" | "VOICE";
  readonly recent: readonly TeamInviteTurn[];
  readonly expected: TeamInviteExpected;
  /** What the fallback words alone decide: HOW_TO, INVITE or null. */
  readonly wordRule: "HOW_TO" | "INVITE" | null;
};

const howTo: TeamInviteExpected = { topic: "TEAM_INVITE", invitee: null };
const invitee = (
  emails: readonly string[],
  role: InviteeRoleValue | null,
): TeamInviteExpected => ({
  topic: "TEAM_INVITE",
  invitee: { emails, role },
});

export const TEAM_INVITE_CASES: readonly TeamInviteCase[] = [
  {
    id: "invite-para-01 workspace access",
    side: "FOUNDER",
    said: "my co-founder needs to get into our workspace here too, what do I do?",
    modality: "TEXT",
    recent: [],
    expected: howTo,
    wordRule: null,
  },
  {
    id: "invite-para-02 can my partner see our deals",
    side: "INVESTOR",
    said: "is there a way for my partner at the firm to see the same deals I see?",
    modality: "TEXT",
    recent: [],
    expected: howTo,
    wordRule: null,
  },
  {
    id: "invite-voice-03 spoken, with an address and a title",
    side: "INVESTOR",
    said: "uh can you get tomas at fictional dot capitalq dot local onto our team as our associate. it's tomas@fictional.capitalq.local",
    modality: "VOICE",
    recent: [],
    expected: invitee(["tomas@fictional.capitalq.local"], "OTHER"),
    wordRule: null,
  },
  {
    id: "invite-fr-04 how-to",
    side: "FOUNDER",
    said: "Comment faire pour que ma collègue rejoigne notre espace sur Capital Q ?",
    modality: "TEXT",
    recent: [],
    expected: howTo,
    wordRule: null,
  },
  {
    id: "invite-es-05 with an address, as admin",
    side: "INVESTOR",
    said: "Agrega a lucia@fictional.capitalq.local a mi equipo como administradora, por favor",
    modality: "TEXT",
    recent: [],
    expected: invitee(["lucia@fictional.capitalq.local"], "ADMIN"),
    wordRule: null,
  },
  {
    id: "invite-act-06 two addresses, no role",
    side: "FOUNDER",
    said: "please bring nia@fictional.capitalq.local and sam@fictional.capitalq.local on board",
    modality: "TEXT",
    recent: [],
    expected: invitee(
      ["nia@fictional.capitalq.local", "sam@fictional.capitalq.local"],
      null,
    ),
    wordRule: null,
  },
  {
    id: "invite-follow-07 the address after the how-to",
    side: "INVESTOR",
    said: "ok it's ada@fictional.capitalq.local, make her a member",
    modality: "TEXT",
    recent: [
      { role: "USER", text: "how can a colleague of mine join us here?" },
      {
        role: "Q",
        text: "To invite a colleague, open Settings → Team, enter the colleague's work email under Invite a colleague, choose Member or Admin as the role, and select Send invitation. Or tell me their work email and whether they should be a Member or an Admin, and I'll prepare the invitation here for you to approve.",
      },
    ],
    expected: invitee(["ada@fictional.capitalq.local"], "MEMBER"),
    wordRule: null,
  },
  {
    id: "invite-neg-08 a meeting invitation",
    side: "INVESTOR",
    said: "invite the Watchly founders to a call on Thursday",
    modality: "TEXT",
    recent: [],
    expected: null,
    wordRule: null,
  },
  {
    id: "invite-neg-09 the data room",
    side: "FOUNDER",
    said: "add my lawyer ada@fictional.capitalq.local to the data room",
    modality: "TEXT",
    recent: [],
    expected: null,
    wordRule: null,
  },
  {
    id: "invite-neg-10 a gate invitation",
    side: "INVESTOR",
    said: "invite Maji Loop to apply through my gate",
    modality: "TEXT",
    recent: [],
    expected: null,
    wordRule: null,
  },
  {
    id: "invite-neg-11 a definition",
    side: "FOUNDER",
    said: "what's the difference between an admin and a member?",
    modality: "TEXT",
    recent: [],
    expected: null,
    wordRule: null,
  },
  {
    id: "invite-neg-12 another company's team",
    side: "INVESTOR",
    said: "who is on Watchly's team, and are they adding people?",
    modality: "TEXT",
    recent: [],
    expected: null,
    wordRule: null,
  },
  {
    id: "invite-plain-13 the live words",
    side: "INVESTOR",
    said: "how do I invite a colleague to Capital Q?",
    modality: "TEXT",
    recent: [],
    expected: howTo,
    wordRule: "HOW_TO",
  },
];

/** The part of a reading this eval grades. */
export type TeamInviteReading = {
  readonly productHelp?:
    | {
        readonly topic: string;
        readonly invitee: {
          readonly emails: readonly string[];
          readonly role: string | null;
        } | null;
      }
    | null
    | undefined;
};

const key = (email: string) => email.trim().toLowerCase();

/** True, or what differs (never the words: the reading's fields only). */
export function gradeTeamInvite(
  expected: TeamInviteExpected,
  reading: TeamInviteReading | null,
): true | string {
  if (reading === null) return "not read";
  const read = reading.productHelp ?? null;
  if (expected === null) {
    return read === null ? true : `productHelp ${read.topic}`;
  }
  if (read === null) return "productHelp null";
  if (read.topic !== expected.topic) return `topic ${read.topic}`;
  const got = read.invitee;
  const want = expected.invitee;
  if (want === null) {
    return got === null ? true : "invitee set";
  }
  if (got === null) return "invitee null";
  const misses: string[] = [];
  if (
    JSON.stringify(got.emails.map(key).sort()) !==
    JSON.stringify(want.emails.map(key).sort())
  ) {
    misses.push(`emails ${got.emails.join(", ")}`);
  }
  if ((got.role ?? null) !== want.role) {
    misses.push(`role ${String(got.role ?? null)}`);
  }
  return misses.length === 0 ? true : misses.join("; ");
}
