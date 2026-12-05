// The search palette (mobile, 4 Dec 2026): one composition for the web
// and a phone, served at q-api `GET /v1/q/search/palette`.
export {
  cardFieldsForAudience,
  matchesName,
  readSearchPalette,
  type SearchPaletteReads,
} from "./palette.js";
// Explore's search (mobile page loaders item 12), served at q-api
// `GET /v1/q/explore/search`.
export {
  parseExploreQuery,
  readExploreSearch,
  relatedExploreSearches,
  type CountryWord,
  type ExploreSearchReads,
  type SectorWord,
} from "./explore.js";
