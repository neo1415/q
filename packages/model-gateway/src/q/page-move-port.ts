import type { QResultBlock } from "@capital-q/contracts";
import type { QAnswerRequest } from "@capital-q/q-runtime";

import type {
  QNavigationInput,
  QPageMoveReading,
} from "./navigation-decision.js";

/** The turn as the decision reads it (the answer path's own reads). */
export type QPageMoveTurn = {
  readonly utterance: string;
  readonly recentTurns: QNavigationInput["recentTurns"];
  readonly pageText: string | null;
  /**
   * C10: the answer path will say what the turn reader read about
   * navigation (`heard`), or that the turn was answered unread (settle,
   * awaitPublished or late). The decision then waits for it, bounded by
   * its own deadline. Absent: no reading follows; the decision stands.
   */
  readonly readingFollows?: boolean | undefined;
  /**
   * Batch-12 latency: stores the decision's move as its own Q message the
   * moment the decision lands, while the answer may still be writing, so
   * the page pane moves within the decision's own time (the browser
   * follows a stored message at once). Absent: the move joins the answer
   * (settle) or follows it (late).
   */
  readonly publish?:
    | ((move: {
        readonly content: string;
        readonly blocks: readonly QResultBlock[];
      }) => Promise<{ readonly messageId: string } | undefined>)
    | undefined;
};

/**
 * W4 in the answer path. `start` runs the decision beside the answer's own
 * reads when the screen carries the Q Workspace (`screen.workspace`
 * present); `settle` is awaited just before the answer's message is
 * stored -- never inside its transaction -- and adds the page pane's move
 * to its blocks. Absent workspace: nothing starts and nothing changes
 * (N1 and the legacy intents stand).
 */
export type QPageMovePort = {
  readonly start: (request: QAnswerRequest, turn: QPageMoveTurn) => void;
  /**
   * C10 (TURN_READER v84): the turn reader's navigation intent for this
   * run, as soon as its reading has started, and whether code itself moves
   * to the reader's GO destination at once. The decision waits for it
   * (bounded by its own deadline) and is gated by it (`gateByReading`). A
   * run that never reads (a code lane) is heard as null when its answer is
   * stored: the decision stands, as before.
   */
  readonly heard?:
    | ((
        request: QAnswerRequest,
        reading: Promise<QPageMoveReading | null>,
      ) => void)
    | undefined;
  readonly settle: (
    request: QAnswerRequest,
    blocks: readonly QResultBlock[] | undefined,
    options?: {
      /**
       * The answer's own moves are code's exact commands (a page by its
       * name, "yes, open it" to Q's offer): they stand over the decision.
       * Absent: the answer model's own acts, which the decision outranks.
       */
      readonly keepAnswerMoves?: boolean | undefined;
    },
  ) => Promise<readonly QResultBlock[] | undefined>;
  /**
   * Batch-8 replay: a decision still running when the answer was stored
   * (and the answer moved nothing itself) follows it: its move and a short
   * line, for the answer path to store before the run completes. Null when
   * there is none.
   */
  /**
   * The message the decision's move was published as, waiting for the
   * decision until its deadline; null when it moves nothing. For a code
   * answer that would otherwise say a record could not be opened while the
   * pane moved there (batch 7 #3): the move's message is the answer.
   */
  /**
   * C10 (opened-record.ts): the blocks this run's move was already
   * published with as its own message, if any; read when the answer is
   * stored, so its words are held to the record the pane opened.
   */
  readonly movedTo?:
    | ((request: QAnswerRequest) => readonly QResultBlock[] | undefined)
    | undefined;
  readonly awaitPublished?:
    ((request: QAnswerRequest) => Promise<string | null>) | undefined;
  readonly late?:
    | ((request: QAnswerRequest) => Promise<{
        readonly content: string;
        readonly blocks: readonly QResultBlock[];
      } | null>)
    | undefined;
};
