import type { ListSort } from "@capital-q/network/ranking";

/**
 * The Pipeline's score figures and orders (owner 2026-10-17 and
 * 2026-10-18). The rules are the Network context's (mobile page loaders,
 * 5 Dec 2026), shared with the API, which ranks the Table and Board
 * itself; the List still orders its rows with the same rule. Nothing is
 * computed or blended here.
 */
export {
  hasUnicornScores,
  listOrdered,
  pipelineScoresById,
  pipelineScoresOf,
  rankByScore,
  rankBySuitability,
  scoreOf,
  UNKNOWN_SCORES,
  unicornView,
  type ListSort,
  type PipelineScores,
  type UnicornCell,
} from "@capital-q/network/ranking";

/**
 * The List layout's order from the URL: a sort the person chose stays;
 * with none, an investor sees suitability first and a founder (who has no
 * suitability) the latest change first.
 */
export function listSortOf(
  value: string | undefined,
  side: "INVESTOR" | "COMPANY" | "NONE",
): ListSort {
  if (side !== "INVESTOR") return "recent";
  return value === "recent"
    ? "recent"
    : value === "unicorn"
      ? "unicorn"
      : "suitability";
}
