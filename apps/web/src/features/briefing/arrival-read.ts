/**
 * The arrival briefing's reads, put together: the composition lives in
 * q-core (`@capital-q/q-core/arrival`, mobile phase 2) so the Q API and the
 * web assemble it by one rule.
 */
export {
  CARDS_MAX,
  readArrival,
  shownOf,
  type ArrivalReadInput,
  type ArrivalReads,
} from "@capital-q/q-core/arrival";
