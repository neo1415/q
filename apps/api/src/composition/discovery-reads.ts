import type { SavedCompanyPreviewDto } from "@capital-q/contracts";
import {
  CompanyIdSchema,
  type CompanyId,
  type CompanyProfileFacts,
} from "@capital-q/companies";
import type { FounderFacts } from "@capital-q/investor-onboarding";
import {
  actorPrincipal,
  type DisclosureAccessService,
} from "@capital-q/permissions";
import type { ActorContext } from "@capital-q/security";

/**
 * Discovery reads composed for the bearer API (mobile loaders, 5 Dec 2026,
 * audit items 3 and 4). Each is a batch over one context's public port,
 * authorised from the verified actor; no SQL here.
 */

/**
 * QO-42: the reader's OWN company as GateQ qualifies it (stage, country,
 * classifications), resolved from the actor's organisation, never the
 * request. Null: they have none.
 */
export function founderFactsReader(dependencies: {
  readonly findOrganisationCompany?:
    | ((
        tenantId: ActorContext["tenantId"],
        organisationId: NonNullable<ActorContext["organisationId"]>,
      ) => Promise<{ readonly id: string } | null | undefined>)
    | undefined;
  readonly projectionFor: (input: {
    readonly tenantId: ActorContext["tenantId"];
    readonly companyId: string;
  }) => Promise<{
    readonly currentStageCode: string | null;
    readonly headquartersCountry: string | null;
    readonly classifications: FounderFacts["classifications"];
  } | null>;
}): (actor: ActorContext) => Promise<FounderFacts | null> {
  return async (actor) => {
    if (actor.organisationId === undefined) return null;
    const company = await dependencies.findOrganisationCompany?.(
      actor.tenantId,
      actor.organisationId,
    );
    if (company == null) return null;
    const projection = await dependencies.projectionFor({
      tenantId: actor.tenantId,
      companyId: company.id,
    });
    return projection === null
      ? null
      : {
          stageCode: projection.currentStageCode,
          headquartersCountry: projection.headquartersCountry,
          classifications: projection.classifications,
        };
  };
}

/** The most rows one Saved or Passed read previews (the list's own cap). */
const PREVIEWS_MAX = 200;

/**
 * Audit item 4: Saved and Passed as rows, not bare ids. The same rule as a
 * company's network preview (`GET /v1/companies/:id/network-preview`): the
 * reader's own organisation's company, or one disclosure lets them view
 * as network-visible or public. One profile read and one disclosure batch
 * for the whole list; a company they may no longer see is absent.
 */
export function savedCompanyPreviews(dependencies: {
  readonly findCanonicalCompanyProfiles: (
    companyIds: readonly CompanyId[],
  ) => Promise<readonly CompanyProfileFacts[]>;
  readonly disclosure: Pick<DisclosureAccessService, "evaluateMany">;
}): (
  actor: ActorContext,
  companyIds: readonly string[],
) => Promise<ReadonlyMap<string, SavedCompanyPreviewDto>> {
  return async (actor, companyIds) => {
    const ids = [
      ...new Set(
        companyIds.flatMap((id) => {
          const parsed = CompanyIdSchema.safeParse(id);
          return parsed.success ? [parsed.data] : [];
        }),
      ),
    ].slice(0, PREVIEWS_MAX);
    const out = new Map<string, SavedCompanyPreviewDto>();
    if (ids.length === 0) return out;
    const profiles = await dependencies.findCanonicalCompanyProfiles(ids);
    const own = (company: CompanyProfileFacts) =>
      actor.organisationId !== undefined &&
      company.tenantId === actor.tenantId &&
      company.organisationId === actor.organisationId;
    const asked = profiles.filter((company) => !own(company));
    const decisions =
      asked.length === 0
        ? []
        : await dependencies.disclosure.evaluateMany(
            asked.map((company) => ({
              principal: actorPrincipal(actor),
              resource: { type: "company" as const, id: company.id },
              requestedAccess: "view" as const,
            })),
          );
    const visible = new Set(
      asked
        .filter((_, index) => {
          const decision = decisions[index];
          return (
            decision?.outcome === "ALLOW" &&
            (decision.reasonCode === "NETWORK_VISIBLE" ||
              decision.reasonCode === "PUBLIC_EXTERNAL")
          );
        })
        .map((company) => company.id),
    );
    for (const company of profiles) {
      if (!own(company) && !visible.has(company.id)) continue;
      out.set(company.id, {
        companyId: company.id,
        canonicalName: company.canonicalName,
        shortDescription: company.shortDescription,
        currentStageCode: company.currentStageCode,
        headquartersCountry: company.headquartersCountry,
      });
    }
    return out;
  };
}
