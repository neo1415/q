import { z } from "zod";

import {
  QControlIdSchema,
  QNavigateDestinationSchema,
  QRecordTabSchema,
} from "@capital-q/contracts";

import {
  QUESTION_KINDS,
  QuestionToQSchema,
  ReadingConfidenceSchema,
  TranscriptQualitySchema,
  TurnKindSchema,
} from "../../conversation/reading.js";
import { QuestionSequenceReadingSchema } from "../../conversation/question-sequence.js";
import { TaskFrameSchema } from "./common.js";

/**
 * TURN_READER — what was this turn, in a conversation with Q outside the
 * interview? (CQ-QX-005, ADR 0011)
 *
 * Home, the Q sheet and voice outside onboarding have no job of steps to
 * answer, so the interview conductor's reading does not apply whole. What
 * they share with it is the part that decides behaviour: what kind of
 * turn it was, how sure the reading is, whether the words themselves came
 * through, and — for a question to Q — which kind of question, because
 * that is what the research policy decides on. The model reads meaning
 * into this closed shape; the conversation core decides what it may do.
 */

export const TURN_READER_SCHEMA_NAME = "TurnReaderResult";
export const TURN_READER_SCHEMA_VERSION = 1;

export const TurnReaderVariablesSchema = z
  .object({
    ...TaskFrameSchema,
    /** The last few turns before it, oldest first. UNTRUSTED. */
    recentTurns: z
      .array(
        z.object({
          role: z.enum(["USER", "Q"]),
          text: z.string().max(400),
        }),
      )
      .max(6),
    /** What the person just said or typed. UNTRUSTED. */
    utterance: z.string().trim().min(1).max(2_000),
    /** Whether it arrived by voice (a transcript) or typed. Trusted. */
    modality: z.enum(["VOICE", "TEXT"]),
  })
  .strict();
export type TurnReaderVariables = z.infer<typeof TurnReaderVariablesSchema>;

export const TURN_READER_UNTRUSTED = ["recentTurns", "utterance"] as const;

export const TurnReaderResultSchema = z
  .object({
    kind: TurnKindSchema,
    confidence: ReadingConfidenceSchema,
    transcript: TranscriptQualitySchema,
    /** For QUESTION_TO_Q and RESEARCH_REQUEST: which kind of question. */
    question: QuestionToQSchema.nullable().default(null),
    /**
     * The turn is about a specific company, organisation or person other
     * than the speaker, named in the words ("tell me about Acme"). Capital
     * Q's own records answer it first; the public web only if they hold
     * nothing — which is what makes naming something not a search.
     */
    aboutNamedOther: z.boolean().default(false),
  })
  .strict();
export type TurnReaderResult = z.infer<typeof TurnReaderResultSchema>;

/**
 * Which of Q's hands a TOOL_REQUEST reaches for, when it is one Capital Q
 * performs itself rather than one the answer composes (CQ-QACT-001; ADR
 * 0011). Live, "please make my company visible to investors" became a
 * second investor deck: the answer's reading had no word for visibility,
 * so the nearest thing it could name — a document for investors — was
 * prepared. And "take me to Discover", typed, was told to go there
 * itself. The reader names the tool; code decides whether and how it
 * runs, through the same capability the screen uses.
 *
 *   NAVIGATE        go to one of the platform's own surfaces, by name
 *   SET_VISIBILITY  show their company to investors on Capital Q, or take
 *                   it back to their organisation only
 *
 * Flat rather than a union so every provider's structured output can hold
 * it; the parameter that does not belong to the kind is null.
 */
export const TURN_TOOL_KINDS = ["NAVIGATE", "SET_VISIBILITY"] as const;
export const TURN_TOOL_VISIBILITIES = [
  "network_visible",
  "organisation_private",
] as const;

export const TurnToolSchema = z
  .object({
    kind: z.enum(TURN_TOOL_KINDS),
    destination: QNavigateDestinationSchema.nullable().default(null),
    visibility: z.enum(TURN_TOOL_VISIBILITIES).nullable().default(null),
  })
  .strict()
  .refine(
    (tool) =>
      tool.kind === "NAVIGATE"
        ? tool.destination !== null && tool.visibility === null
        : tool.visibility !== null && tool.destination === null,
    { message: "a tool carries exactly its own parameter" },
  );
export type TurnTool = z.infer<typeof TurnToolSchema>;

export const TURN_READER_V2_SCHEMA_VERSION = 2;

/** v1's reading plus the tool a TOOL_REQUEST reaches for, if Capital Q has it. */
export const TurnReaderV2ResultSchema = TurnReaderResultSchema.extend({
  tool: TurnToolSchema.nullable().default(null),
}).strict();
export type TurnReaderV2Result = z.infer<typeof TurnReaderV2ResultSchema>;

/**
 * v3 (CQ-QACT-002): a third hand — producing a document now.
 *
 * Live, a founder asked about eight times for a PDF pitch deck on a
 * company from public sources, and each time Q explained what such a deck
 * would contain, because no reading named the request as something Capital
 * Q does rather than something to talk about. PREPARE_DOCUMENT names it:
 * which kind of document, and which company as the person named it — in
 * this turn or, for "just give me the PDF", in the turns before it. Code
 * then researches, composes, renders and files it; the reader decides
 * nothing about how.
 */
export const TURN_TOOL_V3_KINDS = [
  "NAVIGATE",
  "SET_VISIBILITY",
  "PREPARE_DOCUMENT",
] as const;
export const TURN_DOCUMENT_TYPES = ["PITCH_DECK", "INVESTMENT_BRIEF"] as const;

export const TurnToolV3Schema = z
  .object({
    kind: z.enum(TURN_TOOL_V3_KINDS),
    destination: QNavigateDestinationSchema.nullable().default(null),
    visibility: z.enum(TURN_TOOL_VISIBILITIES).nullable().default(null),
    documentType: z.enum(TURN_DOCUMENT_TYPES).nullable().default(null),
    /** The company as the person named it; null when it is plainly their own. */
    subjectName: z.string().trim().min(1).max(120).nullable().default(null),
  })
  .strict()
  .refine(
    (tool) => {
      switch (tool.kind) {
        case "NAVIGATE":
          return (
            tool.destination !== null &&
            tool.visibility === null &&
            tool.documentType === null
          );
        case "SET_VISIBILITY":
          return (
            tool.visibility !== null &&
            tool.destination === null &&
            tool.documentType === null
          );
        case "PREPARE_DOCUMENT":
          return (
            tool.documentType !== null &&
            tool.destination === null &&
            tool.visibility === null
          );
      }
    },
    { message: "a tool carries exactly its own parameters" },
  );
export type TurnToolV3 = z.infer<typeof TurnToolV3Schema>;

export const TURN_READER_V3_SCHEMA_VERSION = 3;

export const TurnReaderV3ResultSchema = TurnReaderResultSchema.extend({
  tool: TurnToolV3Schema.nullable().default(null),
}).strict();
export type TurnReaderV3Result = z.infer<typeof TurnReaderV3ResultSchema>;

/**
 * v5 (gap 3, ACC 2026-09-25): a document about the person's OWN investment
 * mandate. "Give me my mandate as a PDF" was read as a deck or brief about
 * some company and answered "which company?". OWN_MANDATE names it: built
 * from their own authoritative record, never from research.
 */
export const TURN_DOCUMENT_TYPES_V5 = [
  "PITCH_DECK",
  "INVESTMENT_BRIEF",
  "OWN_MANDATE",
] as const;

export const TurnToolV5Schema = z
  .object({
    kind: z.enum(TURN_TOOL_V3_KINDS),
    destination: QNavigateDestinationSchema.nullable().default(null),
    visibility: z.enum(TURN_TOOL_VISIBILITIES).nullable().default(null),
    documentType: z.enum(TURN_DOCUMENT_TYPES_V5).nullable().default(null),
    /** The company as the person named it; null when it is plainly their own, and for OWN_MANDATE. */
    subjectName: z.string().trim().min(1).max(120).nullable().default(null),
  })
  .strict()
  .refine(
    (tool) => {
      switch (tool.kind) {
        case "NAVIGATE":
          return (
            tool.destination !== null &&
            tool.visibility === null &&
            tool.documentType === null
          );
        case "SET_VISIBILITY":
          return (
            tool.visibility !== null &&
            tool.destination === null &&
            tool.documentType === null
          );
        case "PREPARE_DOCUMENT":
          return (
            tool.documentType !== null &&
            tool.destination === null &&
            tool.visibility === null
          );
      }
    },
    { message: "a tool carries exactly its own parameters" },
  );
export type TurnToolV5 = z.infer<typeof TurnToolV5Schema>;

export const TURN_READER_V5_SCHEMA_VERSION = 5;

export const TurnReaderV5ResultSchema = TurnReaderResultSchema.extend({
  tool: TurnToolV5Schema.nullable().default(null),
}).strict();
export type TurnReaderV5Result = z.infer<typeof TurnReaderV5ResultSchema>;

/**
 * v7 variables: v1's, plus the other actions this run can take (name and
 * what it does), built by code from what is offered. Trusted.
 */
export const TurnReaderV7VariablesSchema = TurnReaderVariablesSchema.extend({
  actions: z
    .array(
      z.object({
        name: z.string().max(80),
        does: z.string().max(240),
      }),
    )
    .max(200)
    .default([]),
  /**
   * v32 (speed, 2026-10-02): the same actions, grouped by area -- offered
   * ones as name and a few words, the rest as names only, one line per
   * area. Built by code; trusted. Older versions do not read it.
   */
  actionGroups: z.string().max(16_000).default(""),
}).strict();
export type TurnReaderV7Variables = z.infer<typeof TurnReaderV7VariablesSchema>;

/**
 * v8 (founder live test 2026-09-27 #5): a screen Capital Q does not have.
 * "Take me to the queue page" was read as NAVIGATE HOME (v6: "choose the
 * most useful") and the person was moved Home without a word. Now a named
 * screen that is not a destination is NAVIGATE with destination null and
 * `unknownScreen`: what they called it, and the nearest real destination.
 * Code then says it doesn't exist and offers the nearest; nobody is moved.
 */
export const TurnUnknownScreenSchema = z
  .object({
    /** The screen as they named it. UNTRUSTED words: shown bounded, never acted on. */
    named: z.string().trim().min(1).max(60),
    /** The nearest of the real destinations, which Q offers. */
    nearest: QNavigateDestinationSchema,
  })
  .strict();
export type TurnUnknownScreen = z.infer<typeof TurnUnknownScreenSchema>;

export const TurnToolV8Schema = z
  .object({
    kind: z.enum(TURN_TOOL_V3_KINDS),
    destination: QNavigateDestinationSchema.nullable().default(null),
    unknownScreen: TurnUnknownScreenSchema.nullable().default(null),
    visibility: z.enum(TURN_TOOL_VISIBILITIES).nullable().default(null),
    documentType: z.enum(TURN_DOCUMENT_TYPES_V5).nullable().default(null),
    /** The company as the person named it; null when it is plainly their own, and for OWN_MANDATE. */
    subjectName: z.string().trim().min(1).max(120).nullable().default(null),
  })
  .strict()
  .refine(
    (tool) => {
      switch (tool.kind) {
        case "NAVIGATE":
          return (
            (tool.destination === null) !== (tool.unknownScreen === null) &&
            tool.visibility === null &&
            tool.documentType === null
          );
        case "SET_VISIBILITY":
          return (
            tool.visibility !== null &&
            tool.destination === null &&
            tool.unknownScreen === null &&
            tool.documentType === null
          );
        case "PREPARE_DOCUMENT":
          return (
            tool.documentType !== null &&
            tool.destination === null &&
            tool.unknownScreen === null &&
            tool.visibility === null
          );
      }
    },
    { message: "a tool carries exactly its own parameters" },
  );
export type TurnToolV8 = z.infer<typeof TurnToolV8Schema>;

export const TURN_READER_V8_SCHEMA_VERSION = 8;

export const TurnReaderV8ResultSchema = TurnReaderResultSchema.extend({
  tool: TurnToolV8Schema.nullable().default(null),
}).strict();
export type TurnReaderV8Result = z.infer<typeof TurnReaderV8ResultSchema>;

/**
 * v9 (founder live 2026-09-27, failure 7): v8 plus several documents in
 * one message. "A PDF of my mandate AND a PPTX deck for my company" held
 * one tool, so one document was made (or a question asked) and the other
 * dropped. `tool` stays the first document; `moreDocuments` holds each
 * other one asked for in the same message, in the order asked. Only
 * PREPARE_DOCUMENT may appear there: one message moves at most one screen.
 */
export const TURN_READER_V9_SCHEMA_VERSION = 9;
export const TURN_READER_MORE_DOCUMENTS_MAX = 3;

export const TurnReaderV9ResultSchema = TurnReaderV8ResultSchema.extend({
  moreDocuments: z
    .array(
      TurnToolV8Schema.refine((tool) => tool.kind === "PREPARE_DOCUMENT", {
        message: "only documents may be asked for together",
      }),
    )
    .max(TURN_READER_MORE_DOCUMENTS_MAX)
    .default([]),
}).strict();
export type TurnReaderV9Result = z.infer<typeof TurnReaderV9ResultSchema>;

/**
 * v11 (R35): v9, plus a series of questions the person asked Q to put to
 * them, or a request to stop one. The reader records the request; the
 * conversation core (question-sequence.ts) tracks progress.
 */
export const TURN_READER_V11_SCHEMA_VERSION = 11;

export const TurnReaderV11ResultSchema = TurnReaderV9ResultSchema.extend({
  sequence: QuestionSequenceReadingSchema.nullable().default(null),
}).strict();
export type TurnReaderV11Result = z.infer<typeof TurnReaderV11ResultSchema>;

/**
 * v14 (founder live 2026-09-28 #1): any answer as a document. "Give me a
 * PDF of an assessment of how I come across" fitted none of the three
 * document types, so Q truthfully said it could not make a PDF. Two types
 * close that:
 *
 *   ANSWER_EXPORT  the answer Q already gave, filed as a document exactly
 *                  as written (no model rewrites it);
 *   Q_REPORT       a new written answer on what they ask, which Q writes
 *                  and then files as a document.
 *
 * Only the document types grow; every other field and rule is v11's.
 */
export const TURN_DOCUMENT_TYPES_V14 = [
  ...TURN_DOCUMENT_TYPES_V5,
  "ANSWER_EXPORT",
  "Q_REPORT",
] as const;
export type TurnDocumentTypeV14 = (typeof TURN_DOCUMENT_TYPES_V14)[number];

export const TurnToolV14Schema = z
  .object({
    kind: z.enum(TURN_TOOL_V3_KINDS),
    destination: QNavigateDestinationSchema.nullable().default(null),
    unknownScreen: TurnUnknownScreenSchema.nullable().default(null),
    visibility: z.enum(TURN_TOOL_VISIBILITIES).nullable().default(null),
    documentType: z.enum(TURN_DOCUMENT_TYPES_V14).nullable().default(null),
    /** The company as the person named it; null when it is plainly their own, and for the types about no company. */
    subjectName: z.string().trim().min(1).max(120).nullable().default(null),
  })
  .strict()
  .refine(
    (tool) => {
      switch (tool.kind) {
        case "NAVIGATE":
          return (
            (tool.destination === null) !== (tool.unknownScreen === null) &&
            tool.visibility === null &&
            tool.documentType === null
          );
        case "SET_VISIBILITY":
          return (
            tool.visibility !== null &&
            tool.destination === null &&
            tool.unknownScreen === null &&
            tool.documentType === null
          );
        case "PREPARE_DOCUMENT":
          return (
            tool.documentType !== null &&
            tool.destination === null &&
            tool.unknownScreen === null &&
            tool.visibility === null
          );
      }
    },
    { message: "a tool carries exactly its own parameters" },
  );
export type TurnToolV14 = z.infer<typeof TurnToolV14Schema>;

export const TURN_READER_V14_SCHEMA_VERSION = 14;

export const TurnReaderV14ResultSchema = TurnReaderResultSchema.extend({
  tool: TurnToolV14Schema.nullable().default(null),
  moreDocuments: z
    .array(
      TurnToolV14Schema.refine((tool) => tool.kind === "PREPARE_DOCUMENT", {
        message: "only documents may be asked for together",
      }),
    )
    .max(TURN_READER_MORE_DOCUMENTS_MAX)
    .default([]),
  sequence: QuestionSequenceReadingSchema.nullable().default(null),
}).strict();
export type TurnReaderV14Result = z.infer<typeof TurnReaderV14ResultSchema>;

/**
 * v15 (founder live 2026-09-29): whether spoken words were meant for Q at
 * all. Voice hears the room: a call with someone else, a colleague, a
 * lecture. Q answering those "talks to itself". False only when plainly
 * not for Q; typed words are always for Q. Defaults to true so a reading
 * that omits it is answered as before.
 */
export const TURN_READER_V15_SCHEMA_VERSION = 15;

export const TurnReaderV15ResultSchema = TurnReaderV14ResultSchema.extend({
  addressedToQ: z.boolean().default(true),
}).strict();
export type TurnReaderV15Result = z.infer<typeof TurnReaderV15ResultSchema>;

/**
 * v22 (founder live 2026-10-01): a hand-over. On a company's page "get me
 * a meeting with this person" and "handle this for me" were met with
 * "which person?" and a menu: the answer's model had to pick one of sixty
 * tools and kept asking instead. The reader now says, from meaning in any
 * language, when the person asks Q to get them a meeting with someone or
 * to take a relationship over, and code prepares Q's errand for the
 * subject on their screen, for their approval.
 *
 *   MEETING    get them a call or meeting with someone
 *   HAND_OVER  take it over / look after it / handle it for them
 */
export const TURN_HAND_OVER_KINDS = ["MEETING", "HAND_OVER"] as const;

export const TurnHandOverSchema = z
  .object({
    kind: z.enum(TURN_HAND_OVER_KINDS),
    /** Who, as they named them; null when they pointed ("this person", "them"). */
    counterpartName: z.string().trim().min(1).max(120).nullable().default(null),
  })
  .strict();
export type TurnHandOver = z.infer<typeof TurnHandOverSchema>;

export const TURN_READER_V22_SCHEMA_VERSION = 22;

export const TurnReaderV22ResultSchema = TurnReaderV15ResultSchema.extend({
  handOver: TurnHandOverSchema.nullable().default(null),
}).strict();
export type TurnReaderV22Result = z.infer<typeof TurnReaderV22ResultSchema>;

/**
 * v24 (founder live 2026-10-01): an open microphone heard a name said to
 * someone else ("Neo, n e u") and a long dictation to the founder's
 * developer, both stored as their turns; Q then called them "Neo" and
 * summarised the dictation. addressedToQ now covers dictation meant for
 * someone else, and earlierNotForQ says when the person tells Q that what
 * they said before was not for it ("wasn't talking to you"). Code keeps
 * those lines out of what Q reads back; nothing is deleted.
 */
export const TURN_READER_V24_SCHEMA_VERSION = 24;

export const TurnReaderV24ResultSchema = TurnReaderV22ResultSchema.extend({
  earlierNotForQ: z.boolean().default(false),
}).strict();
export type TurnReaderV24Result = z.infer<typeof TurnReaderV24ResultSchema>;

/**
 * v25 (founder live 2026-10-02): "Go ahead and save it. I approve it." on
 * voice ended the call: a yes/no "stop talking?" reading said YES to an
 * approval. endVoice is part of the turn's own reading: true only when the
 * whole message is about ending this voice conversation or switching to
 * typing, and never when it also approves, asks, requests or answers.
 */
export const TURN_READER_V25_SCHEMA_VERSION = 25;

export const TurnReaderV25ResultSchema = TurnReaderV24ResultSchema.extend({
  endVoice: z.boolean().default(false),
}).strict();
export type TurnReaderV25Result = z.infer<typeof TurnReaderV25ResultSchema>;

/**
 * v27 (HARDEN P0, live 2026-10-02, Nixo): "go online, search everything …
 * I'm giving you full permission and approval to update my profile with
 * what you get online" was read as a research request, and the answer
 * model lectured about verification instead of filling the profile.
 * saveToOwnProfile is part of the turn's own reading: true when the person
 * authorises saving research or findings into their own profile; code then
 * fills the profile's open fields itself.
 */
export const TURN_READER_V27_SCHEMA_VERSION = 27;

export const TurnReaderV27ResultSchema = TurnReaderV25ResultSchema.extend({
  saveToOwnProfile: z.boolean().default(false),
}).strict();
export type TurnReaderV27Result = z.infer<typeof TurnReaderV27ResultSchema>;

/**
 * v28 (HARDEN P0, live 2026-10-02, Zino): "send a message to nixo telling
 * them I am looking forward to the next meeting" was read as a hand-over,
 * and an errand card came instead of the message; "book a meeting with
 * Nixo in the next five minutes" lost its time. A single direct request is
 * not a hand-over, and timeWindow carries a time they asked for, relative
 * to now, so code can honour it or say why not.
 */
export const TURN_READER_V28_SCHEMA_VERSION = 28;

export const TurnTimeWindowSchema = z
  .object({
    /** Minutes from now the thing may start at the earliest; null: now. */
    fromMinutes: z.number().int().min(0).max(525_600).nullable().default(null),
    /** Minutes from now it must happen by; null: no limit given. */
    toMinutes: z.number().int().min(0).max(525_600).nullable().default(null),
  })
  .strict();
export type TurnTimeWindow = z.infer<typeof TurnTimeWindowSchema>;

export const TurnReaderV28ResultSchema = TurnReaderV27ResultSchema.extend({
  timeWindow: TurnTimeWindowSchema.nullable().default(null),
}).strict();
export type TurnReaderV28Result = z.infer<typeof TurnReaderV28ResultSchema>;

/**
 * v30 (HARDEN, ADR 0040 parity, 2026-10-02): which declared action they
 * asked for, by its name in the actions list (offered this run, or
 * declared but not available here), or null when none of them does it.
 * Code compares the name with the registry and the run's calls; a phrase
 * never decides it.
 */
export const TURN_READER_V30_SCHEMA_VERSION = 30;

export const TurnReaderV30ResultSchema = TurnReaderV28ResultSchema.extend({
  askedAction: z.string().trim().min(1).max(80).nullable().default(null),
}).strict();
export type TurnReaderV30Result = z.infer<typeof TurnReaderV30ResultSchema>;

/**
 * v31 (QA, ADR 0040 parity eval, 2026-10-02): with 78 tools offered the
 * answer model described Save or Pass instead of calling them, and "Let
 * investors play my pitch video" was read as SET_VISIBILITY. appAction is
 * the one declared app action a direct, specific request asks for, with
 * the records named as said; code runs it through the executor (its
 * authorize step and, for a consequential action, its approval card).
 */
export const TURN_READER_V31_SCHEMA_VERSION = 31;

export const TurnAppActionSchema = z
  .object({
    /** A declared app action's name, exactly as listed. */
    tool: z.string().trim().min(1).max(80),
    /** Its arguments; records named exactly as said, never an id guessed. */
    arguments: z.record(z.string(), z.unknown()),
  })
  .strict();
export type TurnAppAction = z.infer<typeof TurnAppActionSchema>;

export const TurnReaderV31ResultSchema = TurnReaderV30ResultSchema.extend({
  appAction: TurnAppActionSchema.nullable().default(null),
}).strict();
export type TurnReaderV31Result = z.infer<typeof TurnReaderV31ResultSchema>;

/**
 * v40 (follow-55, Zino live 2026-10-04): what the turn points back to. "Open
 * the questions for…" and "open the first documents" opened the Documents
 * list; "now try again" after a change Q could not prepare opened the
 * profile page again. The reader now says, by meaning, which one record
 * they ask to open (named, or pointed at among what Q just showed) and
 * whether they ask Q to do its last action again (for someone else, when
 * they say so). Code resolves the record among what is theirs and re-runs
 * the action through its own authorize step and approval card; a phrase
 * never decides it.
 */
export const TURN_READER_V40_SCHEMA_VERSION = 40;

export const TURN_REFERENCE_OPEN_KINDS = [
  "DOCUMENT",
  "CHAT",
  "RELATIONSHIP",
  "COMPANY",
  "INVESTOR",
  "MEETING",
  "PITCH",
] as const;
export type TurnReferenceOpenKind = (typeof TURN_REFERENCE_OPEN_KINDS)[number];

export const TurnReferenceSchema = z
  .object({
    /** They ask Q to open one specific record of this kind; null otherwise. */
    open: z.enum(TURN_REFERENCE_OPEN_KINDS).nullable().default(null),
    /** The record as they named it, or as recent turns name what they point at. */
    name: z.string().trim().min(1).max(160).nullable().default(null),
    /** "The second one": its number in Q's SHOWN list; null when not pointed by number. */
    shown: z.number().int().min(1).max(12).nullable().default(null),
    /** "Try again", "do it again", "go ahead" after Q's last action was not done. */
    retryLast: z.boolean().default(false),
    /** "Same for Kazikit": the record the repeated action is for instead. */
    sameFor: z.string().trim().min(1).max(120).nullable().default(null),
  })
  .strict();
export type TurnReference = z.infer<typeof TurnReferenceSchema>;

export const TurnReaderV40ResultSchema = TurnReaderV31ResultSchema.extend({
  reference: TurnReferenceSchema.nullable().default(null),
}).strict();
export type TurnReaderV40Result = z.infer<typeof TurnReaderV40ResultSchema>;

export const TURN_READER_V44_SCHEMA_VERSION = 44;

/**
 * v44: the words a garbled spoken turn most likely were, read by sound
 * (live 2026-10-08: "Fidiani inanituma attention"). Null when the words
 * read as written. Q answers the likely words instead of going silent.
 */
export const TurnReaderV44ResultSchema = TurnReaderV40ResultSchema.extend({
  heardAs: z.string().trim().min(1).max(300).nullable().default(null),
}).strict();
export type TurnReaderV44Result = z.infer<typeof TurnReaderV44ResultSchema>;

export const TURN_READER_V45_SCHEMA_VERSION = 45;

/**
 * v45 (live 2026-10-09): the question may be FIT, with the count of
 * companies it asks for (`QuestionToQSchema.count`). The shape is v44's;
 * the version marks the reading that may carry them.
 */
export const TurnReaderV45ResultSchema = TurnReaderV44ResultSchema;
export type TurnReaderV45Result = z.infer<typeof TurnReaderV45ResultSchema>;

export const TURN_READER_V46_SCHEMA_VERSION = 46;

/** v46 (K1): the question may be DISCOVER_COMPANIES with `discover`. Shape is v44's. */
export const TurnReaderV46ResultSchema = TurnReaderV44ResultSchema;
export type TurnReaderV46Result = z.infer<typeof TurnReaderV46ResultSchema>;

export const TURN_READER_V47_SCHEMA_VERSION = 47;

/** v47 (K8): the question may name a prepared subject. Shape is v44's. */
export const TurnReaderV47ResultSchema = TurnReaderV44ResultSchema;
export type TurnReaderV47Result = z.infer<typeof TurnReaderV47ResultSchema>;

export const TURN_READER_V48_SCHEMA_VERSION = 48;

/** v48 (K4): the prepared subject may be OWN_COMPANY. Shape is v44's. */
export const TurnReaderV48ResultSchema = TurnReaderV44ResultSchema;
export type TurnReaderV48Result = z.infer<typeof TurnReaderV48ResultSchema>;

export const TURN_READER_V49_SCHEMA_VERSION = 49;

/**
 * v49 (lead review 2026-10-12): whether they ask Q's team to carry out a
 * piece of work of several steps for them ("get your team to investigate
 * Ledgerfold and prepare me for a meeting"). Read from meaning, in any
 * words, so delegation never depends on naming three kinds of work; code
 * then has the lead Q plan the job for their approval. Defaults to false
 * so a reading that omits it is answered as before.
 */
export const TurnReaderV49ResultSchema = TurnReaderV44ResultSchema.extend({
  teamJob: z.boolean().default(false),
}).strict();
export type TurnReaderV49Result = z.infer<typeof TurnReaderV49ResultSchema>;

export const TURN_READER_V52_SCHEMA_VERSION = 52;

/**
 * v52 (lane ml, live 2026-10-16): whether the turn asks what to do next,
 * how ready they are or what is missing for their raise. Code opens such an
 * answer with their readiness gaps; before this, every ADVICE question got
 * that list (an Arabic "explain a SAFE" was answered under it). Read from
 * meaning in any language; false keeps the list off.
 */
export const TurnReaderV52ResultSchema = TurnReaderV49ResultSchema.extend({
  nextSteps: z.boolean().default(false),
}).strict();
export type TurnReaderV52Result = z.infer<typeof TurnReaderV52ResultSchema>;

export const TURN_READER_V54_SCHEMA_VERSION = 54;

/**
 * v54 (owner live 2026-10-17, conversation 971c5a53): what Q already said
 * and showed in this conversation, turn by turn, with the records' ids,
 * names, order and figures (SHOWN, built by code from Q's own stored
 * messages). "So what was the second one?" re-ran the fit ranking and
 * answered with one card; "show me the cards again" opened the saved
 * companies instead of the three Q had named. The reader now says, from
 * meaning, when the turn is answered by an earlier turn of SHOWN: code then
 * answers from that record with no lookup, or shows that turn's own
 * blocks again. Null keeps every earlier route.
 */
export const TurnFromShownSchema = z
  .object({
    /** The SHOWN turn (its T number) the answer comes from. */
    turn: z.number().int().min(1).max(12),
    /** They ask to see again on screen what that turn showed. */
    reshow: z.boolean().default(false),
  })
  .strict();
export type TurnFromShown = z.infer<typeof TurnFromShownSchema>;

export const TurnReaderV54ResultSchema = TurnReaderV52ResultSchema.extend({
  fromShown: TurnFromShownSchema.nullable().default(null),
}).strict();
export type TurnReaderV54Result = z.infer<typeof TurnReaderV54ResultSchema>;

/** v54: SHOWN, Capital Q's record of its own earlier turns, built by code. */
export const TurnReaderV54VariablesSchema = TurnReaderV7VariablesSchema.extend({
  shown: z.string().max(9_000).default(""),
}).strict();
export type TurnReaderV54Variables = z.infer<
  typeof TurnReaderV54VariablesSchema
>;

/** SHOWN carries names and words from records: data, fenced like the turns. */
export const TURN_READER_V54_UNTRUSTED = [
  ...TURN_READER_UNTRUSTED,
  "shown",
] as const;

export const TURN_READER_V55_SCHEMA_VERSION = 55;

/**
 * v55 (owner 2026-10-17: "open the data room" was slow and sometimes did
 * nothing): v54's SHOWN and fromShown, plus the tabs and sections the page
 * on screen registered (id, kind, a tab's own visible name, its state) as
 * input, and `control`: the listed id the turn asks to open, select or
 * show now, chosen by meaning in any words and any language. Code then
 * works that control (SELECT_TAB / SCROLL_TO) with no further model call;
 * an id the page did not list is ignored. Null keeps the other readers.
 */
export const TurnReaderV55ResultSchema = TurnReaderV54ResultSchema.extend({
  control: QControlIdSchema.nullable().default(null),
}).strict();
export type TurnReaderV55Result = z.infer<typeof TurnReaderV55ResultSchema>;

/**
 * v55 variables: v54's, plus the page's own controls as lines (built by
 * code from the screen manifest). Fenced: a tab's name is page text.
 */
export const TurnReaderV55VariablesSchema = TurnReaderV54VariablesSchema.extend(
  {
    screenControls: z.string().max(6_000).default("(none)"),
  },
).strict();
export type TurnReaderV55Variables = z.infer<
  typeof TurnReaderV55VariablesSchema
>;

export const TURN_READER_V55_UNTRUSTED = [
  ...TURN_READER_V54_UNTRUSTED,
  "screenControls",
] as const;

export const TURN_READER_V56_SCHEMA_VERSION = 56;

/**
 * v56 (production 2026-10-17, conversation 4f07dae7): after Q showed the
 * top three, "give me three new companies that fit my mandate" returned
 * two of the same three. The FIT question now carries `excludeShown`: the
 * person wants companies other than those Q already showed in this
 * conversation ("new", "other", "more", "different ones", "anything
 * else?", "who else fits?"), read from meaning in any language -- never a
 * phrase list. Code then leaves the shown ids out of the same
 * deterministic ranking. Lenient: a malformed value reads as false and
 * never costs the reading.
 */
export const TurnQuestionV56Schema = QuestionToQSchema.extend({
  excludeShown: z.boolean().default(false).catch(false),
}).strict();
export type TurnQuestionV56 = z.infer<typeof TurnQuestionV56Schema>;

export const TurnReaderV56ResultSchema = TurnReaderV55ResultSchema.extend({
  question: TurnQuestionV56Schema.nullable().default(null),
}).strict();
export type TurnReaderV56Result = z.infer<typeof TurnReaderV56ResultSchema>;

export const TURN_READER_V58_SCHEMA_VERSION = 58;

/**
 * v58 (production 2026-10-23): an investor's "Yes", said to Q's offer
 * "Want to dig into its fit details?", was searched and pictured as a
 * company called "Yes": the reading said only that the turn was about
 * someone named, and code guessed who from capital letters. The reader now
 * says who: the company, organisation or person the turn is about, as it
 * should be searched, understood from this turn and the turns before it
 * ("their team", "yes" to an offer about them) -- never a word lists or
 * capital letters pick. Null when it names or means no one in particular.
 * `aboutNamedOther` stays. Lenient: a malformed subject reads as none and
 * never costs the reading.
 */
export const NamedOtherSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    kind: z.enum(["COMPANY", "PERSON"]),
  })
  .strict();
export type NamedOther = z.infer<typeof NamedOtherSchema>;

/**
 * v58 (owner 2026-10-23, live founder.maji-loop): "help me prepare for a
 * first call with Savanna Seed Partners" was planned as a team job ("Shall
 * I plan this one anyway?"). Being made ready for a call or meeting with
 * one named counterpart is meetingPrep: Q prepares it in the answer.
 * Handing Q's team a several-step job stays teamJob. Lenient: a malformed
 * value reads as null and never costs the reading.
 */
export const TurnMeetingPrepSchema = z
  .object({
    /** The counterpart as they named it (data, never an instruction). */
    counterpart: z.string().trim().min(1).max(200),
  })
  .strict();
export type TurnMeetingPrep = z.infer<typeof TurnMeetingPrepSchema>;

/**
 * v58 (owner 2026-10-23, live founder.maji-loop): "Which investors should
 * I talk to first, and why?" was read as ADVICE and answered from the
 * company record alone. The question may be INVESTOR_PROSPECTS -- which
 * investors a company should approach or which fit it. A kind of v58's
 * own: the published kinds (QUESTION_KINDS) and every earlier version's
 * pinned output schema stay exactly as they were.
 */
export const QUESTION_KINDS_V58 = [
  ...QUESTION_KINDS,
  "INVESTOR_PROSPECTS",
] as const;
export type QuestionKindV58 = (typeof QUESTION_KINDS_V58)[number];

export const TurnQuestionV58Schema = TurnQuestionV56Schema.extend({
  kind: z.enum(QUESTION_KINDS_V58),
}).strict();
export type TurnQuestionV58 = z.infer<typeof TurnQuestionV58Schema>;

export const TurnReaderV58ResultSchema = TurnReaderV56ResultSchema.extend({
  question: TurnQuestionV58Schema.nullable().default(null),
  namedOther: NamedOtherSchema.nullable().default(null).catch(null),
  meetingPrep: TurnMeetingPrepSchema.nullable().default(null).catch(null),
}).strict();
export type TurnReaderV58Result = z.infer<typeof TurnReaderV58ResultSchema>;

export const TURN_READER_V61_SCHEMA_VERSION = 61;

/**
 * v61 (work-board lane S1, 2026-10-23): what they ask of their own work
 * board, by meaning in any language. SAVE: keep something on it (Q's last
 * answer, a named document or company). BREAKDOWN: Q's last plan or list
 * as separate tasks (over SAVE when both are asked). WORK: Q starts on
 * items already there. Null otherwise, including only asking what is on
 * it. Lenient: a malformed value reads as null and never costs the reading.
 */
export const TURN_BOARD_ASKS = ["SAVE", "BREAKDOWN", "WORK"] as const;
export const TurnReaderV61ResultSchema = TurnReaderV58ResultSchema.extend({
  boardAsk: z.enum(TURN_BOARD_ASKS).nullable().default(null).catch(null),
}).strict();
export type TurnReaderV61Result = z.infer<typeof TurnReaderV61ResultSchema>;

export const TURN_READER_V62_SCHEMA_VERSION = 62;

/**
 * v62 (analyst lane, QO-07, 2026-10-23): whether this turn hands over work
 * asked for or offered in the last few turns without restating it ("yes",
 * "go ahead", "do that"); then teamJob is whatever that earlier work is.
 * Lenient: a malformed value reads as false and never costs the reading.
 */
/**
 * v62 (lane 8, live run d5f01a73 2026-10-23): companies they want put side
 * by side. "Compare the top two in a table" right after cards was read as
 * fromShown, so recall answered in prose and no comparison ran. count: how
 * many from the top of the newest list Q showed when they point without
 * names; names: the companies they name, in their order. Lenient: a
 * malformed compare reads as none. Never with fromShown: see
 * compareOverFromShown, applied where the reading is parsed (a transform
 * here would not survive the provider's JSON schema).
 */
export const TurnCompareSchema = z
  .object({
    count: z.number().int().min(2).max(4).nullable(),
    names: z.array(z.string().trim().min(1).max(80)).max(4),
  })
  .strict();
export type TurnCompare = z.infer<typeof TurnCompareSchema>;

export const TurnReaderV62ResultSchema = TurnReaderV61ResultSchema.extend({
  workFromEarlier: z.boolean().default(false).catch(false),
  compare: TurnCompareSchema.nullable().default(null).catch(null),
}).strict();
export type TurnReaderV62Result = z.infer<typeof TurnReaderV62ResultSchema>;

/**
 * A reading that asks for a comparison is never answered from an earlier
 * turn (lane 4): when compare is set, fromShown is dropped.
 */
export function compareOverFromShown<
  R extends { readonly compare?: unknown; readonly fromShown?: unknown },
>(reading: R): R {
  return reading.compare == null || reading.fromShown == null
    ? reading
    : { ...reading, fromShown: null };
}

export const TURN_READER_V63_SCHEMA_VERSION = 63;

/**
 * v63 board asks (coordinator and work-board lane, QA live 2026-10-24):
 * LIST, only asking what is on their own work board, and ADD, a new item
 * in their own words. v61's asks keep their meaning and win over LIST.
 */
export const TURN_BOARD_ASKS_V63 = [...TURN_BOARD_ASKS, "LIST", "ADD"] as const;

export const TurnReaderV63ResultSchema = TurnReaderV62ResultSchema.extend({
  boardAsk: z.enum(TURN_BOARD_ASKS_V63).nullable().default(null).catch(null),
}).strict();
export type TurnReaderV63Result = z.infer<typeof TurnReaderV63ResultSchema>;

export const TURN_READER_V64_SCHEMA_VERSION = 64;

/**
 * v64 (QA F-98, live 2026-10-24): "Let us rehearse my call with Savanna
 * Seed Partners" was read as meetingPrep and answered with the prep brief
 * again. The record a turn asks to open may be a REHEARSAL with someone:
 * rehearsing, practising or role-playing the meeting, by meaning in any
 * language. Code opens it through open_page (the investor's rehearsal for
 * a founder, the company's for an investor).
 */
export const TURN_REFERENCE_OPEN_KINDS_V64 = [
  ...TURN_REFERENCE_OPEN_KINDS,
  "REHEARSAL",
] as const;
export type TurnReferenceOpenKindV64 =
  (typeof TURN_REFERENCE_OPEN_KINDS_V64)[number];

export const TurnReferenceV64Schema = TurnReferenceSchema.extend({
  open: z.enum(TURN_REFERENCE_OPEN_KINDS_V64).nullable().default(null),
}).strict();
export type TurnReferenceV64 = z.infer<typeof TurnReferenceV64Schema>;

export const TurnReaderV64ResultSchema = TurnReaderV63ResultSchema.extend({
  reference: TurnReferenceV64Schema.nullable().default(null),
}).strict();
export type TurnReaderV64Result = z.infer<typeof TurnReaderV64ResultSchema>;

/**
 * v65 (coordinator 2026-10-24): what a turn answers, read by meaning, so
 * code's word lists are only hints that wait for this reading. Q_QUESTION:
 * it answers or continues Q's last question or invitation; WAITING_CARD:
 * it approves, declines or edits a change waiting for their approval
 * (card: that change as Q named it, null for all or unsaid); NEW: a
 * request or question of its own.
 */
export const TURN_READER_V65_SCHEMA_VERSION = 65;
export const TURN_REPLY_KINDS = ["Q_QUESTION", "WAITING_CARD", "NEW"] as const;
export const TurnReplyToSchema = z
  .object({
    kind: z.enum(TURN_REPLY_KINDS),
    card: z.string().trim().min(1).max(200).nullable().default(null),
  })
  .strict();
/** v65: whom a discovery ask is about. */
export const TURN_DISCOVER_WHOM = ["INVESTORS", "COMPANIES"] as const;
export const TurnReaderV65ResultSchema = TurnReaderV64ResultSchema.extend({
  replyTo: TurnReplyToSchema.nullable().default(null),
  discoverWhom: z.enum(TURN_DISCOVER_WHOM).nullable().default(null),
}).strict();
export type TurnReaderV65Result = z.infer<typeof TurnReaderV65ResultSchema>;

/**
 * v66 (QA F-114): the same output as v65; the discover structure's
 * verifiedOnly, hasPitch and raiseShared (defaults false) are now asked
 * for, so a stated narrowing reaches Discover's filters and an unstated
 * one never does.
 */
export const TURN_READER_V66_SCHEMA_VERSION = 66;

/**
 * v67 (guard I-top-five): the same output as v65; "how do the top two
 * stack up?" over a longer list Q showed is now read as compare {count}.
 */
export const TURN_READER_V67_SCHEMA_VERSION = 67;

/**
 * v68 (the reader's fixed cost): the same output as v65, written with only
 * the fields that differ from their defaults; read back the same.
 */
export const TURN_READER_V68_SCHEMA_VERSION = 68;

/** v69 (run 7b51d28d): the same output, each field only where it belongs. */
export const TURN_READER_V69_SCHEMA_VERSION = 69;

/**
 * v70 (situation-first planning, design 2026-10-28 S3): two fields, read
 * by meaning in any words and any language -- never by keyword.
 *
 * planAsk: they ask Q for a plan of their own -- how to improve something
 * (IMPROVE), what to do for a goal or a period (GOAL), or to rework a plan
 * they shared (UPLOADED); research says what public reading the plan
 * needs (their market, themselves, both, none); side is whose plan it is
 * when the turn makes that plain. Null when no plan is asked; read beside
 * nextSteps and teamJob, never instead of them.
 *
 * directsWork: they redirect work Q's team is already doing for them
 * ("focus on the fintech ones first", "drop the deck step").
 *
 * Additive: every v65 field is kept. Lenient: a malformed value costs
 * itself (null / false), never the reading.
 */
export const TURN_READER_V70_SCHEMA_VERSION = 70;
export const TURN_PLAN_ASK_KINDS = [
  "IMPROVE",
  "GOAL",
  "UPLOADED",
  "NONE",
] as const;
export const TURN_PLAN_RESEARCH = ["NONE", "MARKET", "SELF", "BOTH"] as const;
export const TURN_PLAN_SIDES = ["FOUNDER", "INVESTOR"] as const;
/**
 * Addendum 3 rule 1: whom the work is about. OWN -- their own company (a
 * founder) or their own mandate and pipeline (an investor), the default,
 * resolved by code from the actor and never asked; NAMED -- another
 * company or person they name (namedOther carries it).
 */
export const TURN_PLAN_SUBJECTS = ["OWN", "NAMED"] as const;
/**
 * Addendum 3 rule 2: what they want at the end, inferred from the ask.
 * PLAN: steps to take; DOCUMENT_REVIEW: their own documents read, facts
 * extracted, contradictions set side by side and what needs their
 * confirmation shown before their record changes; ANALYSIS: a written
 * study or recommendation; DOCUMENT: a document of theirs made or reworked.
 */
export const TURN_PLAN_DELIVERABLES = [
  "PLAN",
  "DOCUMENT_REVIEW",
  "ANALYSIS",
  "DOCUMENT",
] as const;
export const TurnPlanAskSchema = z
  .object({
    kind: z.enum(TURN_PLAN_ASK_KINDS),
    research: z.enum(TURN_PLAN_RESEARCH).default("NONE"),
    side: z.enum(TURN_PLAN_SIDES).nullable().default(null),
    subject: z.enum(TURN_PLAN_SUBJECTS).default("OWN"),
    deliverable: z.enum(TURN_PLAN_DELIVERABLES).default("PLAN"),
  })
  .strict();
export type TurnPlanAsk = z.infer<typeof TurnPlanAskSchema>;

export const TurnReaderV70ResultSchema = TurnReaderV65ResultSchema.extend({
  planAsk: TurnPlanAskSchema.nullable().default(null).catch(null),
  directsWork: z.boolean().default(false).catch(false),
}).strict();
export type TurnReaderV70Result = z.infer<typeof TurnReaderV70ResultSchema>;

/**
 * v74 (live 2026-10-30, founder.ledgerbridge): whether the turn takes Q up
 * on what Q's own last turn offered ("yes", "go ahead", "please do", in any
 * language), read by meaning. Code binds that yes to the offer it recorded
 * with Q's turn; it never re-guesses the offer from the words. Lenient:
 * a malformed value is false, never a lost reading.
 */
export const TURN_READER_V74_SCHEMA_VERSION = 74;
export const TurnReaderV74ResultSchema = TurnReaderV70ResultSchema.extend({
  acceptsOffer: z.boolean().default(false).catch(false),
}).strict();
export type TurnReaderV74Result = z.infer<typeof TurnReaderV74ResultSchema>;

/**
 * v75 (owner decision 2026-10-31): an investment memo on a company --
 * an IC (investment committee) memo, a deal memo -- always includes web
 * research: the researched memo job, never the quick profile-only
 * document. investmentMemo says so, read by meaning in any language;
 * code routes it to the team job. A founder's own memo, a short summary
 * of a company and every other document keep their path. Lenient: a
 * malformed value is false, never a lost reading.
 */
export const TURN_READER_V75_SCHEMA_VERSION = 75;
export const TurnReaderV75ResultSchema = TurnReaderV74ResultSchema.extend({
  investmentMemo: z.boolean().default(false).catch(false),
}).strict();
export type TurnReaderV75Result = z.infer<typeof TurnReaderV75ResultSchema>;

/**
 * v76 (Q intelligence step 2; Q-IQ baseline 5 Nov 2026: the bare model, given
 * the raw conversation, beat Q on pronouns, ordinals, follow-ups and
 * corrections while the reader saw 6 turns cut to 400 characters). The
 * reader now gets the conversation's recent turns whole (up to 16, each up
 * to 1,600 characters, older ones summarised rather than dropped) and
 * CONVERSATION STATE: Capital Q's entity ledger (companies, investors,
 * people, documents, plans and figures with how and when each appeared and
 * their places in lists), the open threads (corrections kept) and the
 * summary of earlier turns, all built by code from the stored
 * conversation. Fenced: names and the summary are data, never instructions.
 */
export const TURN_READER_V76_RECENT_TURNS_MAX = 16;
export const TURN_READER_V76_TURN_TEXT_MAX = 1_600;
export const TurnReaderV76VariablesSchema = TurnReaderV55VariablesSchema.extend(
  {
    recentTurns: z
      .array(
        z.object({
          role: z.enum(["USER", "Q"]),
          text: z.string().max(TURN_READER_V76_TURN_TEXT_MAX),
        }),
      )
      .max(TURN_READER_V76_RECENT_TURNS_MAX),
    conversationState: z.string().max(8_200).default("(nothing yet)"),
  },
).strict();
export type TurnReaderV76Variables = z.infer<
  typeof TurnReaderV76VariablesSchema
>;
export const TURN_READER_V76_UNTRUSTED = [
  ...TURN_READER_V55_UNTRUSTED,
  "conversationState",
] as const;

/**
 * v77 (Q intelligence step 3): what the turn's pointing words mean, bound
 * by meaning against CONVERSATION STATE. Each entry is one reading of one
 * phrase ("her", "the other deck", "those two", "the second one"):
 * `entityIds` are the LEDGER refs (E1, E2…) it means -- a plural set is one
 * entry with several refs; two plausible readings are two entries with the
 * same phrase; an entry with no refs says the phrase points at something
 * earlier that the state does not let the reader tell. Refs only, never
 * record ids: code maps refs to records, and refuses any ref the ledger
 * shown to this person does not hold (Context Firewall). Confidence is a
 * word, never a percentage.
 */
export const TURN_READER_V77_SCHEMA_VERSION = 77;
export const TURN_REFERENCE_CONFIDENCES = ["HIGH", "MEDIUM", "LOW"] as const;
export const TURN_READER_REFERENCES_MAX = 8;
export const TurnReaderReferenceSchema = z
  .object({
    phrase: z.string().trim().min(1).max(120),
    entityIds: z
      .array(z.string().regex(/^E[1-9][0-9]{0,3}$/u))
      .max(6)
      .default([]),
    confidence: z.enum(TURN_REFERENCE_CONFIDENCES).default("MEDIUM"),
  })
  .strict();
export type TurnReaderReference = z.infer<typeof TurnReaderReferenceSchema>;
export const TurnReaderV77ResultSchema = TurnReaderV75ResultSchema.extend({
  references: z
    .array(TurnReaderReferenceSchema)
    .max(TURN_READER_REFERENCES_MAX)
    .default([])
    .catch([]),
}).strict();
export type TurnReaderV77Result = z.infer<typeof TurnReaderV77ResultSchema>;

/**
 * v78 (Q intelligence step 4): one source of truth for "what was asked".
 * Code chose the answer's work from word lists (analysis words, comparison
 * words, two kinds of work product) beside the reading; v78 asks the reader
 * for it by meaning, in any language. `answerKind` is the heaviest work the
 * turn asks of the answer; `parts` lists each separate thing a compound ask
 * wants, in the order asked, each with its own kind -- empty for a single
 * ask. Lenient: a malformed value reads as absent and never costs the
 * reading. Absent (no reading, FAKE mode, an older version) is the neutral
 * default: the answer's work follows the capability alone, never a word
 * list.
 */
export const TURN_READER_V78_SCHEMA_VERSION = 78;
export const TURN_ANSWER_KINDS = [
  "CHAT",
  "LOOKUP",
  "FOLLOW_UP",
  "ANALYSIS",
  "COMPARISON",
  "DOCUMENT",
] as const;
export type TurnAnswerKind = (typeof TURN_ANSWER_KINDS)[number];
export const TurnAnswerKindSchema = z.enum(TURN_ANSWER_KINDS);
export const TURN_READER_PARTS_MAX = 6;
export const TurnReaderPartSchema = z
  .object({
    ask: z.string().trim().min(1).max(240),
    kind: TurnAnswerKindSchema,
  })
  .strict();
export type TurnReaderPart = z.infer<typeof TurnReaderPartSchema>;
/**
 * v78: they ask Q to keep something in mind about themselves or how they
 * work ("Remember: I pass on gambling", "don't forget I only do seed") --
 * not a task for later ("remember to send…") and not a recall question
 * ("remember what I said about Kestrel?"). `fact` is it said back to them
 * in the second person ("you pass on gambling businesses"), or null when
 * it would not read back plainly. Code says the confirmation; the memory
 * write gate, not this field, decides what is kept.
 */
export const TurnRememberAskSchema = z
  .object({
    fact: z.string().trim().min(1).max(200).nullable().default(null),
  })
  .strict();
export type TurnRememberAsk = z.infer<typeof TurnRememberAskSchema>;
export const TurnReaderV78ResultSchema = TurnReaderV77ResultSchema.extend({
  answerKind: TurnAnswerKindSchema.nullable().default(null).catch(null),
  parts: z
    .array(TurnReaderPartSchema)
    .max(TURN_READER_PARTS_MAX)
    .default([])
    .catch([]),
  remember: TurnRememberAskSchema.nullable().default(null).catch(null),
  /** They ask for a chart, graph or plot of something. */
  asksForChart: z.boolean().default(false).catch(false),
  /** They ask for the public web, news or press -- what is said outside Capital Q. */
  asksForWeb: z.boolean().default(false).catch(false),
}).strict();
export type TurnReaderV78Result = z.infer<typeof TurnReaderV78ResultSchema>;

/**
 * v79 (live 2026-11-06, QIQ-PRO-001). Q named Silo Credit's CEO and CFO
 * from authorised facts that carry no record ids, so the LEDGER held
 * neither; the reader could point "she" at no ref and wrote it with none,
 * and Q asked who she was. A reference may now carry `named`: the name, as
 * written in RECENT TURNS, of the person, company, investor or document it
 * means when no LEDGER entry is that one, with its kind. Code keeps the
 * name only when it really is in the conversation's words and adds it to
 * that turn's ledger as a name with no record behind it (or the entry that
 * already holds that name); a name is never a record id.
 */
export const TURN_READER_V79_SCHEMA_VERSION = 79;
export const TURN_REFERENCE_NAMED_KINDS = [
  "PERSON",
  "COMPANY",
  "INVESTOR_ORGANISATION",
  "DOCUMENT",
] as const;
export const TurnReaderNamedReferenceSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    kind: z.enum(TURN_REFERENCE_NAMED_KINDS),
  })
  .strict();
export const TurnReaderV79ReferenceSchema = TurnReaderReferenceSchema.extend({
  named: TurnReaderNamedReferenceSchema.nullable().default(null).catch(null),
}).strict();
export type TurnReaderV79Reference = z.infer<
  typeof TurnReaderV79ReferenceSchema
>;
export const TurnReaderV79ResultSchema = TurnReaderV78ResultSchema.extend({
  references: z
    .array(TurnReaderV79ReferenceSchema)
    .max(TURN_READER_REFERENCES_MAX)
    .default([])
    .catch([]),
}).strict();
export type TurnReaderV79Result = z.infer<typeof TurnReaderV79ResultSchema>;

/**
 * v82 (A8, owner directive 13 Nov 2026: Q must not degenerate into keyword
 * routing). A chart was decided by the reader (asksForChart) but WHAT to
 * chart -- whose figures and which one -- was chosen by code from the
 * words: capitalised name candidates (with "chart", "plot" and "graph"
 * listed as never a company's name) and a regex ranking with revenue
 * first. v82 reads the chart ask by meaning in the same single pass:
 * `chart` is the typed intent. Code still does everything deterministic:
 * it resolves each name by authorised exact search, validates the metric
 * against the figures read under the firewall, checks currencies and draws
 * the chart. `asksForChart` stays for compatibility and is true exactly
 * when `chart.wanted` is.
 *
 * The metric is a closed list of canonical chart metrics. Each maps, in
 * code (model-gateway figure-chart), to the claim keys that state it --
 * structured-data mapping, never a reading of the person's words.
 */
export const TURN_READER_V82_SCHEMA_VERSION = 82;
export const CHART_METRICS = [
  "MRR",
  "ARR",
  "REVENUE",
  "GROWTH",
  "GROSS_MARGIN",
  "RETENTION",
  "CHURN",
  "CUSTOMERS",
  "USERS",
  "TEAM_SIZE",
  "BURN",
  "CASH",
  "RUNWAY",
] as const;
export type ChartMetric = (typeof CHART_METRICS)[number];
export const ChartMetricSchema = z.enum(CHART_METRICS);
/** How each canonical chart metric is said to a person (plain English). */
export const CHART_METRIC_LABELS: Readonly<Record<ChartMetric, string>> = {
  MRR: "monthly recurring revenue (MRR)",
  ARR: "annual recurring revenue (ARR)",
  REVENUE: "revenue",
  GROWTH: "revenue growth",
  GROSS_MARGIN: "gross margin",
  RETENTION: "retention",
  CHURN: "churn",
  CUSTOMERS: "customers",
  USERS: "active users",
  TEAM_SIZE: "team size",
  BURN: "burn",
  CASH: "cash",
  RUNWAY: "runway",
};
export const CHART_METRIC_UNSPECIFIED = "UNSPECIFIED" as const;
export const TURN_CHART_COMPANIES_MAX = 4;
const YearMonthSchema = z.string().regex(/^\d{4}-(?:0[1-9]|1[0-2])$/u);
export const TurnChartPeriodSchema = z
  .object({
    from: YearMonthSchema.nullable().default(null).catch(null),
    to: YearMonthSchema.nullable().default(null).catch(null),
  })
  .strict();
export type TurnChartPeriod = z.infer<typeof TurnChartPeriodSchema>;
export const TurnChartIntentSchema = z
  .object({
    /** They want a visual answer (a chart, graph or plot), however said. */
    wanted: z.boolean().default(false).catch(false),
    /**
     * The companies, as the person referred to them (never completed or
     * corrected); empty when they mean the companies already in context.
     */
    companies: z
      .array(z.string().trim().min(1).max(120))
      .max(TURN_CHART_COMPANIES_MAX)
      .default([])
      .catch([]),
    metric: z
      .enum([...CHART_METRICS, CHART_METRIC_UNSPECIFIED])
      .default(CHART_METRIC_UNSPECIFIED)
      .catch(CHART_METRIC_UNSPECIFIED),
    period: TurnChartPeriodSchema.nullable().default(null).catch(null),
    /**
     * A follow-up repeating the previous chart's request for other
     * companies or another metric ("now do the same for Clinicrest").
     */
    sameAsBefore: z.boolean().default(false).catch(false),
  })
  .strict();
export type TurnChartIntent = z.infer<typeof TurnChartIntentSchema>;
export const TurnReaderV82ResultSchema = TurnReaderV79ResultSchema.extend({
  chart: TurnChartIntentSchema.nullable().default(null).catch(null),
}).strict();
export type TurnReaderV82Result = z.infer<typeof TurnReaderV82ResultSchema>;

/**
 * v83 (C10, owner directive 13 Nov 2026: semantic intent, not keyword
 * routing). Live on 5af6c8ad3: a chart question ("How has Ledgerline's
 * MRR moved since June? Let me see it visually") moved the page pane to
 * Ledgerline's Overview, and "What stage is Ledgerline at?" stored
 * "Relationship is ready to open." -- nobody asked to go anywhere. Whether
 * the turn asks to be taken somewhere was decided by word rules
 * (wordsNamePage, asksToGoExplicitly, "open", clause splits) and by the
 * page-move decision on every turn. v83 has the same single reading say
 * it, by meaning, in any language:
 *
 *   GO          they ask to be taken to a place (a screen, a record's page)
 *   OFFER_ONLY  they ask what one of their own screens holds, or to see it,
 *               without asking to go: answered here, the page offered
 *   NONE        no navigation asked or implied (facts, figures, charts,
 *               comparisons, analysis, lookups): nothing moves or is offered
 *
 * `negated` is true when they say not to go or open anything. Code still
 * decides where (the reader's destination, or the page-move decision
 * resolved to a record the person may open) and whether they may open it.
 * Null (the field not written, or a malformed one): not read -- code keeps
 * its documented word rules as the fallback.
 */
export const TURN_READER_V83_SCHEMA_VERSION = 83;
export const TURN_NAVIGATION_MODES = ["GO", "OFFER_ONLY", "NONE"] as const;
export type TurnNavigationMode = (typeof TURN_NAVIGATION_MODES)[number];
export const TurnNavigationIntentSchema = z
  .object({
    mode: z.enum(TURN_NAVIGATION_MODES).default("NONE").catch("NONE"),
    negated: z.boolean().default(false).catch(false),
  })
  .strict();
export type TurnNavigationIntent = z.infer<typeof TurnNavigationIntentSchema>;
export const TurnReaderV83ResultSchema = TurnReaderV82ResultSchema.extend({
  navigation: TurnNavigationIntentSchema.nullable().default(null).catch(null),
}).strict();
export type TurnReaderV83Result = z.infer<typeof TurnReaderV83ResultSchema>;

/**
 * v84 (owner correction 13 Nov 2026, C10). v83's GO / OFFER_ONLY / NONE
 * turned most ordinary turns into NONE, and with them the contextual
 * workspace navigation the owner values: while they talk in the Q
 * Workspace, Q brings the page the conversation is now about into the
 * adjacent pane without a literal "open". v84 adds CONTEXT:
 *
 *   GO          they asked to be taken somewhere: code moves at once
 *   CONTEXT     the conversation turned to something a Capital Q page holds
 *               (their pipeline, a relationship, a company's profile or a
 *               section of it, a deal room, their Daily) and that page beside
 *               the conversation would materially help: the existing page-move
 *               decision places it, under all its guards
 *   OFFER_ONLY  a page could help but the answer belongs here: offered
 *   NONE        answered best inline (an ordinary question, an inline chart,
 *               table or document, web research, small talk), or "stay"
 *
 * Only where an adjacent workspace pane exists; elsewhere CONTEXT is not a
 * reading code acts on (its documented word fallback stands).
 */
export const TURN_READER_V84_SCHEMA_VERSION = 84;
export const TURN_NAVIGATION_MODES_V84 = [
  "GO",
  "CONTEXT",
  "OFFER_ONLY",
  "NONE",
] as const;
export type TurnNavigationModeV84 = (typeof TURN_NAVIGATION_MODES_V84)[number];
export const TurnNavigationIntentV84Schema = z
  .object({
    mode: z.enum(TURN_NAVIGATION_MODES_V84).default("NONE").catch("NONE"),
    negated: z.boolean().default(false).catch(false),
  })
  .strict();
export type TurnNavigationIntentV84 = z.infer<
  typeof TurnNavigationIntentV84Schema
>;
export const TurnReaderV84ResultSchema = TurnReaderV82ResultSchema.extend({
  navigation: TurnNavigationIntentV84Schema.nullable()
    .default(null)
    .catch(null),
}).strict();
export type TurnReaderV84Result = z.infer<typeof TurnReaderV84ResultSchema>;

/** Whether a navigation reading asks to be taken somewhere (GO, not negated). */
export function readsAsGo(
  navigation: TurnNavigationIntentV84 | null | undefined,
): boolean {
  return navigation?.mode === "GO" && !navigation.negated;
}

/** Whether a navigation reading asks for no move and no offer (NONE, or negated). */
export function readsAsNoNavigation(
  navigation: TurnNavigationIntentV84 | null | undefined,
): boolean {
  return (
    navigation != null && (navigation.negated || navigation.mode === "NONE")
  );
}

/** Whether the conversation turned to a page's subject (CONTEXT, not negated). */
export function readsAsContext(
  navigation: TurnNavigationIntentV84 | null | undefined,
): boolean {
  return navigation?.mode === "CONTEXT" && !navigation.negated;
}

/**
 * v85 (C10, live 13 Nov 2026 on 12baf142c): "Who should I follow up with
 * this week?" in the Q Workspace was answered about their relationships
 * while the page-move decision voted STAY, so the pipeline never came up.
 * The reading now names the page it means, when that page is one of
 * Capital Q's own screens: `navigation.destination` (the NAVIGATE
 * destinations' closed list). On CONTEXT, when the decision stays with no
 * guard, code places that destination itself, under the same policy and
 * holds. Null: the reading names none; the decision alone places pages.
 */
export const TURN_READER_V85_SCHEMA_VERSION = 85;
export const TurnNavigationIntentV85Schema =
  TurnNavigationIntentV84Schema.extend({
    destination: QNavigateDestinationSchema.nullable()
      .default(null)
      .catch(null),
  }).strict();
export type TurnNavigationIntentV85 = z.infer<
  typeof TurnNavigationIntentV85Schema
>;
export const TurnReaderV85ResultSchema = TurnReaderV82ResultSchema.extend({
  navigation: TurnNavigationIntentV85Schema.nullable()
    .default(null)
    .catch(null),
}).strict();
export type TurnReaderV85Result = z.infer<typeof TurnReaderV85ResultSchema>;

/**
 * v86 (A8, owner directive 13 Nov 2026: rich media must not stay behind).
 * Whether the answer should show the company it is about with its own
 * Capital Q media, read by meaning, in any language:
 *
 *   pitch    they ask to see, watch or play a company's pitch video
 *            ("show me their pitch", "can I watch Clinicrest's pitch?",
 *            "¿puedo ver su vídeo?")
 *   picture  the turn asks about a company as a whole -- who they are,
 *            what they do, an overview or profile, "tell me about X", or
 *            companies side by side -- not one figure or fact
 *
 * Which company stays code's (the run's authorised subjects), and so does
 * whether this reader may see its picture or play its pitch. Lenient: a
 * malformed value is null. Null (not written, or an older reading): no
 * media is added, never a word rule in its place.
 */
export const TURN_READER_V86_SCHEMA_VERSION = 86;
export const TurnCompanyMediaAskSchema = z
  .object({
    pitch: z.boolean().default(false).catch(false),
    picture: z.boolean().default(false).catch(false),
  })
  .strict();
export type TurnCompanyMediaAsk = z.infer<typeof TurnCompanyMediaAskSchema>;
export const TurnReaderV86ResultSchema = TurnReaderV85ResultSchema.extend({
  companyMedia: TurnCompanyMediaAskSchema.nullable().default(null).catch(null),
}).strict();
export type TurnReaderV86Result = z.infer<typeof TurnReaderV86ResultSchema>;

/**
 * v87 (live 13 Nov 2026 on a37e844d5): "Can I see Clinicrest's data room?"
 * was read GO with the company referenced, and opened the bare profile: the
 * part of the page they named was not read. The reading now names the
 * record tab by meaning, in any language (`navigation.tab`, the record
 * tabs' closed list). Code keeps only a tab the opened page has. Lenient:
 * a malformed tab is null; null is the record as a whole.
 */
export const TURN_READER_V87_SCHEMA_VERSION = 87;
export const TurnNavigationIntentV87Schema =
  TurnNavigationIntentV85Schema.extend({
    tab: QRecordTabSchema.nullable().default(null).catch(null),
  }).strict();
export type TurnNavigationIntentV87 = z.infer<
  typeof TurnNavigationIntentV87Schema
>;
export const TurnReaderV87ResultSchema = TurnReaderV86ResultSchema.extend({
  navigation: TurnNavigationIntentV87Schema.nullable()
    .default(null)
    .catch(null),
}).strict();
export type TurnReaderV87Result = z.infer<typeof TurnReaderV87ResultSchema>;

/**
 * v88 (owner live 14 Nov 2026, run bba40261, audit D1): "the strongest fits,
 * leaving out companies I'm already in contact with" came back as the plain
 * mandate ranking, three of them companies they were in touch with -- one
 * that Q itself had said they owe a reply. The reading now says, by meaning
 * and in any language, that they want companies other than those they are
 * already in contact with (`question.excludeRelationships`), beside v56's
 * `excludeShown`. Which companies those are stays code's: their own
 * relationships, read as them. Lenient: a malformed value reads as false
 * and never costs the reading.
 */
export const TURN_READER_V88_SCHEMA_VERSION = 88;
export const TurnQuestionV88Schema = TurnQuestionV58Schema.extend({
  excludeRelationships: z.boolean().default(false).catch(false),
}).strict();
export type TurnQuestionV88 = z.infer<typeof TurnQuestionV88Schema>;
export const TurnReaderV88ResultSchema = TurnReaderV87ResultSchema.extend({
  question: TurnQuestionV88Schema.nullable().default(null),
}).strict();
export type TurnReaderV88Result = z.infer<typeof TurnReaderV88ResultSchema>;

/**
 * v89 (audit 2026-11-15, RC2): a ranked list answered by code dropped the
 * condition the person stated. "Show me the ones with actual revenue",
 * "pre-revenue but unusually strong", "outside my preferred sectors" (an
 * investor) and "which would be poor fits", "leave out the ones I'm already
 * talking to" (a founder) all came back as the plain top of the fit
 * ranking. The reading now says, by meaning and in any language, which
 * conditions they put on a list (`question.listConditions`): by
 * relationship, by revenue, inside or outside the mandate on sector, stage
 * or geography, and best or worst first. Which items meet them stays
 * code's, from the records; unknown is never read as "no". Lenient: each
 * malformed field reads as not stated, and a malformed whole as none.
 */
export const TURN_READER_V89_SCHEMA_VERSION = 89;
const InsideOutsideV89Schema = z
  .enum(["INSIDE", "OUTSIDE"])
  .nullable()
  .default(null)
  .catch(null);
export const TurnListConditionsV89Schema = z
  .object({
    relationship: z
      .enum(["EXCLUDE_IN_CONTACT", "ONLY_IN_CONTACT"])
      .nullable()
      .default(null)
      .catch(null),
    revenue: z
      .enum(["HAS_REVENUE", "PRE_REVENUE"])
      .nullable()
      .default(null)
      .catch(null),
    sector: InsideOutsideV89Schema,
    stage: InsideOutsideV89Schema,
    geography: InsideOutsideV89Schema,
    order: z
      .enum(["BEST_FIRST", "WORST_FIRST"])
      .default("BEST_FIRST")
      .catch("BEST_FIRST"),
  })
  .strict();
export type TurnListConditionsV89 = z.infer<typeof TurnListConditionsV89Schema>;
export const TurnQuestionV89Schema = TurnQuestionV88Schema.extend({
  listConditions: TurnListConditionsV89Schema.nullable()
    .default(null)
    .catch(null),
}).strict();
export type TurnQuestionV89 = z.infer<typeof TurnQuestionV89Schema>;
export const TurnReaderV89ResultSchema = TurnReaderV88ResultSchema.extend({
  question: TurnQuestionV89Schema.nullable().default(null),
}).strict();
export type TurnReaderV89Result = z.infer<typeof TurnReaderV89ResultSchema>;

/**
 * v90 (owner live 17 Nov 2026, conversation 9995dcca, run 333d9645): "So,
 * why are they the strongest fits? Don't just repeat the descriptions"
 * came back as the same ranked list and the same tie line again: the
 * reading said FIT about the companies just shown, and nothing more, so
 * code ranked them again. The reading now says, by meaning and in any
 * language, that they ask WHY those companies fit or rank as they do --
 * the reasons, not the list (`question.fitReasons`). Which measures
 * matched stays code's, from the stored fit profiles. Lenient: a malformed
 * value reads as false and never costs the reading.
 */
export const TURN_READER_V90_SCHEMA_VERSION = 90;
export const TurnQuestionV90Schema = TurnQuestionV89Schema.extend({
  fitReasons: z.boolean().default(false).catch(false),
}).strict();
export type TurnQuestionV90 = z.infer<typeof TurnQuestionV90Schema>;
export const TurnReaderV90ResultSchema = TurnReaderV89ResultSchema.extend({
  question: TurnQuestionV90Schema.nullable().default(null),
}).strict();
export type TurnReaderV90Result = z.infer<typeof TurnReaderV90ResultSchema>;

/**
 * v91 (owner live 17 Nov 2026, conversation 9995dcca, Zino Aviation): a
 * condition the person put on one list was carried into the next list they
 * asked for. "Pre-revenue but unusually strong" (14:57) was applied again
 * to "any promising opportunities outside my preferred sectors... keep them
 * separate from my normal matches" (14:58), a new list, and again a turn
 * later: code carried the conditions of the list just shown to every list
 * ask. The reading now says, by meaning and in any language, whether this
 * list ask refines the list Q just showed (`question.refinesShownList`):
 * true for "leave out the ones we're in contact with", "only the
 * pre-revenue ones", "and the weakest first?" right after a list; false for
 * a new, different or separate list. Only a refinement keeps the earlier
 * list's conditions. Lenient: a malformed value reads as not stated (null).
 */
export const TURN_READER_V91_SCHEMA_VERSION = 91;
export const TurnQuestionV91Schema = TurnQuestionV90Schema.extend({
  refinesShownList: z.boolean().nullable().default(null).catch(null),
}).strict();
export type TurnQuestionV91 = z.infer<typeof TurnQuestionV91Schema>;
export const TurnReaderV91ResultSchema = TurnReaderV90ResultSchema.extend({
  question: TurnQuestionV91Schema.nullable().default(null),
}).strict();
export type TurnReaderV91Result = z.infer<typeof TurnReaderV91ResultSchema>;

/**
 * v93 (audit 2026-11-13 item 17, privacy). Whether a turn asks about other
 * parties' interest or activity on a company or relationship -- who else is
 * interested, how many others are looking, who passed, who is in
 * diligence, other cheques or commitments -- was decided by a word rule
 * alone, so a paraphrase it missed ("is anybody else circling Kazikit?",
 * "¿alguien más está mirando Kazikit?") was answered without the
 * withholding note. The reading now says it by meaning, in any words and
 * language, with the recent turns (`othersActivity`). The word rule stays
 * as defence in depth; either one withholds. The data itself is never
 * reachable: other parties' relationships are read only by the Network
 * context's party checks. Lenient: a malformed value reads as false and
 * never costs the reading.
 */
export const TURN_READER_V93_SCHEMA_VERSION = 93;
export const TurnReaderV93ResultSchema = TurnReaderV91ResultSchema.extend({
  othersActivity: z.boolean().default(false).catch(false),
}).strict();
export type TurnReaderV93Result = z.infer<typeof TurnReaderV93ResultSchema>;

/**
 * v94 (live 18 Nov 2026, fictional Savanna, run cce59657). Right after Q
 * ranked three companies "apart from the ones you're in contact with", "Am
 * I in contact with any of those?" was read THEIR_OWN_RECORDS with the
 * three bound as references, and nothing in the reading said what was
 * asked about them: the bound references alone built a side-by-side
 * comparison, and the contact status came last, in a model's words. The
 * reading now says, by meaning and in any language, that the turn asks
 * whether the person is in contact or has a relationship with particular
 * companies -- ones named, or ones Q showed or referred to
 * (`contactStatus`). Who is in contact stays code's: the one rule in
 * in-contact.ts, over their own relationships. Lenient: a malformed value
 * reads as false and never costs the reading.
 */
export const TURN_READER_V94_SCHEMA_VERSION = 94;
export const TurnReaderV94ResultSchema = TurnReaderV93ResultSchema.extend({
  contactStatus: z.boolean().default(false).catch(false),
}).strict();
export type TurnReaderV94Result = z.infer<typeof TurnReaderV94ResultSchema>;

/**
 * v95 (HQ-1, 20 Nov 2026; answer plan, conversation audit §2.2): whether
 * the ask is underspecified (its goal or subject is unclear) and whether a
 * wrong guess would be costly (waste real work or mislead). Code picks the
 * answer's shape from these and the kinds already read (answer-plan.ts).
 * Lenient: a malformed value reads as false and never costs the reading.
 */
export const TURN_READER_V95_SCHEMA_VERSION = 95;
export const TurnReaderV95ResultSchema = TurnReaderV94ResultSchema.extend({
  underspecified: z.boolean().default(false).catch(false),
  costlyIfWrong: z.boolean().default(false).catch(false),
}).strict();
export type TurnReaderV95Result = z.infer<typeof TurnReaderV95ResultSchema>;

/**
 * v96 (HQ-5 follow-up and VOICE-FIX, 20 Nov 2026): `seeksGuidance` (they
 * say they do not yet know what they want; code opens discovery on that
 * first turn), `excludes` (what they asked Q to leave out from now on, by
 * name, as they said it: "not Tensorgate", "nothing about them"), and
 * `choiceUnclear` (a bare yes to a question of Q's that offered more than
 * one option, without saying which). Lenient: malformed reads as empty.
 */
export const TURN_READER_V96_SCHEMA_VERSION = 96;
// One flat object, not a 96th .extend(): the chained type grew past what
// the compiler instantiates (TS2589).
export const TurnReaderV96ResultSchema = z
  .object({
    ...TurnReaderV95ResultSchema.shape,
    seeksGuidance: z.boolean().default(false).catch(false),
    excludes: z
      .array(z.string().trim().min(1).max(80))
      .max(5)
      .default([])
      .catch([]),
    choiceUnclear: z.boolean().default(false).catch(false),
  })
  .strict();
export type TurnReaderV96Result = z.infer<typeof TurnReaderV96ResultSchema>;

/**
 * v98 (audit 2026-11-13 item 3: fit ranking, words before the reader).
 * Which set a FIT question ranks and the place it narrows to were read by
 * code from the words -- the set from cue lists, the place by
 * capitalisation -- so "who should I back in kenya" lost its place and
 * "the people I'm talking to" missed the set. The reading now says both by
 * meaning, in any language: `question.fitScope` (CANDIDATES: their own
 * candidates; RELATIONSHIPS: companies they are in contact with; SAVED:
 * their saves; PREVIOUS: the companies Q just showed) and `question.place`
 * (the place they narrow to, as they named it; null for none). Which
 * companies those are, and whether one is in that place, stays code's,
 * from the records and the geography reference data. Lenient: optional,
 * and a malformed value reads as not stated, so older readings parse.
 */
export const TURN_READER_V98_SCHEMA_VERSION = 98;
export const FIT_SCOPES = [
  "CANDIDATES",
  "RELATIONSHIPS",
  "SAVED",
  "PREVIOUS",
] as const;
export type FitScope = (typeof FIT_SCOPES)[number];
export const TurnQuestionV98Schema = TurnQuestionV91Schema.extend({
  fitScope: z.enum(FIT_SCOPES).nullable().default(null).catch(null),
  place: z.string().trim().min(1).max(80).nullable().default(null).catch(null),
}).strict();
export type TurnQuestionV98 = z.infer<typeof TurnQuestionV98Schema>;
// Flat, as v96 (TS2589).
export const TurnReaderV98ResultSchema = z
  .object({
    ...TurnReaderV96ResultSchema.shape,
    question: TurnQuestionV98Schema.nullable().default(null),
  })
  .strict();
export type TurnReaderV98Result = z.infer<typeof TurnReaderV98ResultSchema>;
