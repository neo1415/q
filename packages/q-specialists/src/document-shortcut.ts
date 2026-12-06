import { documentAskOf, type DocumentAsk } from "./instant-request.js";
import {
  shortcutWords,
  verbModeOf,
  withoutHesitations,
} from "./page-request.js";

/**
 * Audit 2026-11-13 item 1, documents by name (Lane 7, `documentAskOf`):
 * the closed-set discipline of `pageShortcutOf`, `tabShortcutOf`,
 * `namedRecordShortcutOf` and ordinal-shortcut.ts. Code may open a document
 * before the turn reader runs only for:
 *   - one sentence of SHORTCUT_MAX_CHARS (60) characters or less, not taken
 *     back (`shortcutWords`), spoken hesitations read out first;
 *   - a go or show verb (`verbModeOf`: "open", "take me to", "show me",
 *     "pull up");
 *   - a document named by its exact title or type, which the person may
 *     open: the document tools find it under their own authorize step, and
 *     it opens only when the asked words are its title, or a run of whole
 *     words in its title, or its type (`documentNamedExactly`).
 * Everything else is the reader's: a question about a document, a
 * critique, a comparison, a longer or multi-part turn ("open the term sheet
 * and tell me the valuation"), a document Q cannot find, a near name the
 * tools matched only by meaning, and negations. No word list is added or
 * widened here: the shape is the existing shortcut's, and exactness is a
 * comparison with the document's own title or type, record data.
 */
export function documentShortcutOf(text: string): DocumentAsk | null {
  const plain = withoutHesitations(text);
  const said = shortcutWords(plain);
  if (said === null || verbModeOf(said) === null) return null;
  return documentAskOf(plain);
}

/** Letters and digits as words, lower case, accents folded. */
function words(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[_\W]+/gu, " ")
    .trim();
}

/**
 * Whether the document as asked is this document exactly: its title, a run
 * of whole words in its title ("term sheet" in "Halyard term sheet v3"), or
 * its type ("PITCH_DECK" for "pitch deck"). A near title the tools matched
 * by meaning ("incorporation document" for "Certificate of incorporation")
 * is not: the reader decides it.
 */
export function documentNamedExactly(
  asked: string,
  found: {
    readonly title?: string | null | undefined;
    readonly type?: string | null | undefined;
  },
): boolean {
  const wanted = words(asked);
  if (wanted.length === 0) return false;
  const title = found.title == null ? "" : words(found.title);
  if (title.length > 0 && ` ${title} `.includes(` ${wanted} `)) return true;
  return found.type != null && words(found.type) === wanted;
}
