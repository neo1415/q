import type { PointedAt } from "./answer-offers.js";
import type { ReferenceBinding } from "./reference-binding.js";

/**
 * Audit 2026-11-13 items 13 and 14 (owner C10: no keyword routing): what a
 * turn's pointing words mean is the turn reader's to say -- its
 * `references` (bound by code against the conversation's ledger, see
 * reference-binding), its `reference.shown` (a numbered place in what Q
 * showed) and its `fromShown` (an answer from an earlier shown turn).
 *
 * Code's own binding of the words (conversation-entities: "him", "them",
 * "those two", "this one", "go back to…", "the second one") runs beside it
 * and is used:
 *   - when the turn was not read at all (the reader failed, or an older
 *     reading carries no references): the words decide, unchanged;
 *   - for a place in a list ("the second one", "the first two") the
 *     reading pointed at -- a pointing phrase it read, a numbered place in
 *     SHOWN, or a shown turn -- and, when the reading bound records, only
 *     where code's place is those very records. Ordinal parsing itself is
 *     structure, not interpretation;
 *   - for a pronoun bound to their page (the ledger does not hold the
 *     page's lists), only when the reading read a pointing phrase it could
 *     not bind.
 * Every other code binding is dropped once the turn is read: a guess from
 * the conversation's focus ("him" as the last company opened) never
 * outvotes the reading.
 *
 * Neither side can reach a record the person may not see: code binds only
 * to records on the page the firewall kept and in Q's own answers to this
 * person, and the reader only to refs of the ledger built from those
 * (bindReferences refuses any other). Binding grants nothing; every read
 * or act still goes through its tool's authorize step.
 */

/** The parts of the reading this decision reads (QTurnReading). */
export type ReadingOfReferences = {
  readonly reference?: { readonly shown?: number | null } | null | undefined;
  readonly fromShown?: unknown;
  readonly references?:
    | readonly {
        readonly entityIds: readonly string[];
        readonly named?: unknown;
      }[]
    | undefined;
} | null;

const PLACES: ReadonlySet<string> = new Set(["ORDINAL", "POSITIONS"]);

function boundIds(binding: ReferenceBinding | null): readonly string[] {
  if (binding?.kind !== "BOUND") return [];
  return binding.bound.flatMap((one) =>
    one.entities.flatMap((entity) =>
      entity.id === null ? [] : [entity.id.toLowerCase()],
    ),
  );
}

/**
 * Whether code's binding of the turn's words still stands once the turn
 * reading (`read`) and its own binding (`binding`, null when nothing was
 * bound or the reading was not taken) are known. See the module comment.
 */
export function codeBindingStands(
  read: ReadingOfReferences,
  pointed: PointedAt | null,
  binding: ReferenceBinding | null,
): boolean {
  if (pointed === null) return false;
  // No reading: the words decide, as before.
  if (read === null || read.references === undefined) return true;
  // A page control ("open the readiness tab") or code's own "ask which"
  // note binds no record: not a reference the reading replaces.
  if (pointed.ask === null || pointed.resolved === null) return true;
  const references = read.references;
  const pointsBack = references.length > 0;
  const ids = boundIds(binding);
  const resolved = pointed.resolved;
  const entities =
    resolved.kind === "ONE" ? [resolved.entity] : resolved.entities;
  if (PLACES.has(pointed.ask.kind)) {
    if (ids.length > 0) {
      return entities.every((entity) => ids.includes(entity.id.toLowerCase()));
    }
    return (
      pointsBack ||
      (read.reference?.shown ?? null) !== null ||
      (read.fromShown ?? null) !== null
    );
  }
  // Pronouns: only their page's binding, and only for a phrase the reading
  // read and could not bind (nothing in the ledger, no name).
  const unbound =
    pointsBack &&
    references.every(
      (reference) =>
        reference.entityIds.length === 0 &&
        (reference.named === undefined || reference.named === null),
    );
  return (
    unbound &&
    ids.length === 0 &&
    resolved.kind === "ONE" &&
    resolved.via === "PAGE"
  );
}

/**
 * What of code's binding the reader is told as [Q context]: places in a
 * list, their page's records and controls -- which the ledger does not
 * hold -- but never a pronoun guessed from the conversation's focus or a
 * generic pair, which the reader binds itself from CONVERSATION STATE. The
 * early reading (read beside the firewall) never had code's binding; this
 * keeps the late one the same.
 */
export function readerHintOf(pointed: PointedAt | null): PointedAt | null {
  if (pointed === null) return null;
  if (pointed.ask === null || pointed.resolved === null) return pointed;
  if (PLACES.has(pointed.ask.kind)) return pointed;
  return pointed.resolved.kind === "ONE" && pointed.resolved.via === "PAGE"
    ? pointed
    : null;
}

/** The names a binding's references bound (records or names said). */
function boundNames(binding: ReferenceBinding | null): readonly string[] {
  if (binding?.kind !== "BOUND") return [];
  const names = binding.bound.flatMap((one) =>
    one.entities.flatMap((entity) =>
      entity.name === null || entity.name.trim().length === 0
        ? []
        : [entity.name.trim()],
    ),
  );
  return names
    .filter(
      (name, index) =>
        names.findIndex(
          (other) => other.toLowerCase() === name.toLowerCase(),
        ) === index,
    )
    .slice(0, 6);
}

/**
 * The answer request's view of the reading for follow-ups (audit items 13,
 * 14): `wantsFresh` (v104; a reading's null is false), `acceptsOffer` (v74;
 * items 15, 16) and what its
 * references pointed at. Empty when the turn was not read, so the words
 * remain the fallback downstream.
 */
export function followUpFieldsOfReading(
  read:
    | (ReadingOfReferences & {
        readonly wantsFresh?: boolean | null | undefined;
        readonly acceptsOffer?: boolean | undefined;
        readonly confidence?: string | undefined;
      })
    | null,
  binding: ReferenceBinding | null,
): {
  readonly acceptsOffer?: boolean;
  readonly wantsFresh?: boolean;
  readonly referenceReading?: {
    readonly pointsBack: boolean;
    readonly names: readonly string[];
  };
} {
  if (read === null) return {};
  return {
    // Audit items 15, 16: whether they took Q up on its offer, by meaning
    // (v74); a low-confidence reading takes nothing up, as answer.ts.
    acceptsOffer: read.acceptsOffer === true && read.confidence !== "LOW",
    ...(read.wantsFresh === undefined
      ? {}
      : { wantsFresh: read.wantsFresh === true }),
    ...(read.references === undefined
      ? {}
      : {
          referenceReading: {
            pointsBack: read.references.length > 0,
            names: boundNames(binding),
          },
        }),
  };
}
