import { z } from "zod";

import {
  CompanyIdSchema,
  CompanyMemberNotFoundError,
} from "@capital-q/companies";
import {
  COMPANY_FOUNDER_BACKGROUND_ME_PATH,
  IDEMPOTENCY_KEY_HEADER,
  IdempotencyKeyHeaderSchema,
  SaveFounderBackgroundRequestSchema,
  SaveFounderBackgroundResponseSchema,
  type SaveFounderBackgroundResponse,
} from "@capital-q/contracts";

import { defineAppAction, portMissing, type AnyAppAction } from "../define.js";

const SaveBackground = z
  .object({
    companyId: CompanyIdSchema,
    idempotencyKey: IdempotencyKeyHeaderSchema,
    input: SaveFounderBackgroundRequestSchema,
  })
  .strict();

/** The services own the authorization; a declaration adds no looser path. */
const servicesDecide = () => Promise.resolve({ ok: true as const });

/**
 * F4: a founder's own background from their profile (their title at the
 * company, previous roles, education) in one save, moved from the web
 * (4 Dec 2026) so a phone takes the same step. Two facts underneath, each
 * through its own companies use case under its own capability check: the
 * founder profile (versioned: a stale version is the service's 409), and
 * the membership title, written with the relationship and founder flag
 * their membership already holds so only the title changes. About the
 * caller only: the company is input, and the service decides it is theirs.
 *
 * The person's own Save on the profile is the declaration. Q has no
 * separate tool for it: Q changes the bio through update_my_founder_profile
 * and the title through set_my_company_role, each on a card they approve.
 */
export const FOUNDER_BACKGROUND_SAVE: AnyAppAction = defineAppAction<
  z.infer<typeof SaveBackground>,
  SaveFounderBackgroundResponse
>({
  name: "company.founder_background.me.save",
  short: "save my founder background",
  area: "records",
  classification: "CONSEQUENTIAL",
  does: "Saves their own founder background (their title at the company, previous roles and education) in one step, as the profile's Save does; their relationship to the company is kept.",
  input: SaveBackground,
  output: z.custom<SaveFounderBackgroundResponse>(),
  authorize: servicesDecide,
  run: async (ports, context, input) => {
    const companies = ports.companies ?? portMissing("companies");
    const scope = { actor: context.actor, companyId: input.companyId };
    let profileVersion: number | null = null;
    const summaries = input.input.summaries;
    if (summaries !== undefined) {
      const saved = await companies.updateMyFounderProfile({
        ...scope,
        input: {
          ...(summaries.expectedVersion === undefined
            ? {}
            : { expectedVersion: summaries.expectedVersion }),
          professionalSummary: summaries.professionalSummary,
          backgroundSummary: summaries.backgroundSummary,
        },
        correlationId: context.correlationId,
      });
      profileVersion = saved.version;
    }
    const businessTitle = input.input.businessTitle;
    if (businessTitle === undefined)
      return { profileVersion, titleSaved: false };
    // Keep the relationship they already have; only the title changes.
    // No membership yet is the one absence; any other failure stops here
    // rather than writing a guessed relationship over theirs.
    const mine = await companies
      .getMyCompanyMembership(scope)
      .catch((error: unknown) => {
        if (error instanceof CompanyMemberNotFoundError) return null;
        throw error;
      });
    await companies.upsertMyCompanyMembership({
      ...scope,
      input: {
        relationshipType: mine?.relationshipType ?? "team_member",
        isFounder: mine?.isFounder ?? true,
        businessTitle,
      },
      correlationId: context.correlationId,
    });
    return { profileVersion, titleSaved: true };
  },
  targets: (input) => [{ kind: "COMPANY", companyId: input.companyId }],
  card: () => ({
    summary: "Save your founder background",
    preview: "Your title at the company, previous roles and education.",
  }),
  done: () => "Your background is saved.",
  http: {
    method: "PUT",
    path: COMPANY_FOUNDER_BACKGROUND_ME_PATH,
    fromRequest: (params, body, headers) => ({
      companyId: params["companyId"],
      idempotencyKey: headers[IDEMPOTENCY_KEY_HEADER],
      input: body,
    }),
    respond: (out) => SaveFounderBackgroundResponseSchema.parse(out),
  },
  viaTool: "update_my_founder_profile",
});
