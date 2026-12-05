import { containsCompanyName, RunRead } from "./card-subjects.js";

/**
 * Live 2026-12-05 (production b329c0133, run f9c0d534): asked to map her
 * saves, the model's answer named three saved companies and asked for a
 * map; the map placed every company the run had read -- her feed, her
 * relationships and the companies she had PASSED on -- under "Where
 * they're based", beside words about three countries.
 *
 * A map the model asks for (E4) places only the companies its own answer
 * names (its words and its findings), as this run's authorised reads
 * returned them. Anything else the run happened to read is not what the
 * answer is about, so it is not drawn; none named, no company map. A map
 * of one of their sets drawn by code (companies-map.ts) is unaffected.
 */
export function readNamedInAnswer(
  read: RunRead,
  result: {
    readonly answer?: string | undefined;
    readonly findings?: readonly { readonly statement: string }[] | undefined;
  },
): RunRead {
  const said = [
    result.answer ?? "",
    ...(result.findings ?? []).map((finding) => finding.statement),
  ].join("\n");
  const named = new RunRead();
  for (const [companyId, name] of read.companyNames) {
    if (!containsCompanyName(said, name)) continue;
    named.companyNames.set(companyId, name);
    const country = read.countries.get(companyId);
    if (country !== undefined) named.countries.set(companyId, country);
  }
  return named;
}
