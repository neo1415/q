import "server-only";

import {
  getFitCompare,
  getFitProfiles,
  getFitTop,
  listPassedCompanies,
  listSavedCompanies,
} from "@capital-q/api-client";
import {
  compareFitProfiles,
  FIT_IDS_MAX,
  FitCompareQuerySchema,
  type FitBand,
  type FitComparisonDto,
  type FitProfileDto,
  type SavedCompaniesDto,
  type SavedCompanyPreviewDto,
} from "@capital-q/contracts";

import { countryLabel, stageLabel } from "@/features/company/declared-labels";
import { apiSession, qApiSession } from "@/features/q/context";

/**
 * Saved, Passed and Compare in one place (app prototype "shortlist",
 * option 1): the investor's own interaction state, its rows as the API
 * previews them (the network-preview rule, so one no longer discoverable
 * is simply absent; audit item 4), its fit with the investor's own mandate
 * from the Q API in one batch, and the top three as the fit model orders
 * them, with the API's own NO_MANDATE answer.
 * Q does not choose: the order is the fit model's, and nothing watched or
 * skipped changes it. Every read is under the investor's own session.
 */

export type ShortlistRow = {
  readonly companyId: string;
  readonly name: string;
  readonly description: string | null;
  /** "Seed · Kenya"; null when nothing is declared. */
  readonly facts: string | null;
  /** Fit with the reader's mandate; null when it could not be read. */
  readonly band: FitBand | null;
};

export type TopState =
  | { readonly kind: "READY"; readonly comparison: FitComparisonDto }
  | { readonly kind: "NO_MANDATE" }
  | { readonly kind: "ERROR" };

export type Shortlist = {
  /** Null: the list could not be read (never "nothing saved"). */
  readonly saved: readonly ShortlistRow[] | null;
  readonly passed: readonly ShortlistRow[] | null;
  readonly top: TopState;
  /** The picked companies, when the address names 2 to 4 valid ids. */
  readonly picked: FitComparisonDto | null;
  readonly pickedAsked: boolean;
};

function row(
  company: SavedCompanyPreviewDto,
  profile: FitProfileDto | null,
): ShortlistRow {
  const facts = [
    stageLabel(company.currentStageCode),
    countryLabel(company.headquartersCountry),
  ].filter((part): part is string => part !== null);
  return {
    companyId: company.companyId,
    name: company.canonicalName,
    description: company.shortDescription,
    facts: facts.length === 0 ? null : facts.join(" · "),
    band: profile?.band ?? null,
  };
}

/** The API's rows; an older API's bare ids read as "could not be read". */
function previewRows(
  list: SavedCompaniesDto | null,
): readonly SavedCompanyPreviewDto[] | null {
  return list?.items ?? null;
}

export async function loadShortlist(compareIds?: string): Promise<Shortlist> {
  const [session, q] = await Promise.all([apiSession(), qApiSession()]);
  const query =
    compareIds === undefined
      ? null
      : FitCompareQuerySchema.safeParse({ ids: compareIds });
  const [savedList, passedList, top, picked] = await Promise.all([
    session === null
      ? Promise.resolve(null)
      : listSavedCompanies(session).catch(() => null),
    session === null
      ? Promise.resolve(null)
      : listPassedCompanies(session).catch(() => null),
    topState(q),
    query === null || !query.success || q === null
      ? Promise.resolve(null)
      : getFitCompare(q, query.data.ids).catch(() => null),
  ]);
  const savedRows = previewRows(savedList);
  const savedIds = (savedRows ?? []).map((company) => company.companyId);
  const fits =
    q === null || savedIds.length === 0
      ? new Map<string, FitProfileDto>()
      : await getFitProfiles(q, savedIds.slice(0, FIT_IDS_MAX))
          .then(
            (found) =>
              new Map(
                found.items.map((item) => [item.companyId, item.profile]),
              ),
          )
          .catch(() => new Map<string, FitProfileDto>());
  const rows = (list: readonly SavedCompanyPreviewDto[] | null) =>
    list === null
      ? null
      : list.map((company) =>
          row(company, fits.get(company.companyId) ?? null),
        );
  const saved = rows(savedRows);
  return {
    // Best fit first: band, then confidence, then strong parameters; a
    // company without a fit goes last, never hidden (the shared rule).
    saved:
      saved === null
        ? null
        : [...saved].sort((a, b) =>
            compareFitProfiles(
              fits.get(a.companyId) ?? null,
              fits.get(b.companyId) ?? null,
            ),
          ),
    passed: rows(previewRows(passedList)),
    top,
    picked,
    pickedAsked: query !== null,
  };
}

async function topState(
  q: Awaited<ReturnType<typeof qApiSession>>,
): Promise<TopState> {
  if (q === null) return { kind: "ERROR" };
  try {
    const comparison = await getFitTop(q, 3);
    // The Q API says NO_MANDATE itself (audit item 4).
    return comparison.state === "NO_MANDATE"
      ? { kind: "NO_MANDATE" }
      : { kind: "READY", comparison };
  } catch {
    return { kind: "ERROR" };
  }
}
