import "server-only";

import { getGatewayApplicantMe } from "@capital-q/api-client";

import { getSessionUser } from "@/auth/session";
import { apiSession } from "@/features/q/context";

import type { AppliedHere } from "./already-applied";
import type { FormPrefill, Material } from "./form-model";

/**
 * What the GateQ form starts from for a signed-in founder (F1): their
 * company's profile and the documents they could choose to share. Nothing
 * here is sent anywhere: the form shows it, the founder changes what they
 * like, and only what they confirm and tick leaves when they press Send.
 *
 * Mobile page loaders item 15: the API composes it
 * (`GET /v1/gateq/public/:publicId/me`, the caller's own data only) with
 * whether they already applied here in the server's own window (live D5).
 * The contact email is their own signed-in email, from their session.
 */
export type FounderFormContext = {
  readonly signedIn: boolean;
  readonly prefill: FormPrefill | null;
  readonly needsCompany: boolean;
  readonly materials: readonly Material[];
  /** Their own sent application here within the window; null when none or unread. */
  readonly applied: AppliedHere | null;
};

const TYPE_WORDS: Readonly<Record<string, string>> = {
  PITCH_DECK: "Pitch deck",
  FINANCIAL_MODEL: "Financial model",
  MANAGEMENT_ACCOUNTS: "Management accounts",
  COMPANY_PROFILE: "Company profile",
  FINANCIAL: "Financials",
};

const NOTHING = {
  prefill: null,
  needsCompany: false,
  materials: [],
  applied: null,
} as const;

export async function founderFormContext(
  gatewayPublicId: string,
): Promise<FounderFormContext> {
  const user = await getSessionUser().catch(() => null);
  if (user === null) return { signedIn: false, ...NOTHING };
  const session = await apiSession();
  if (session === null) return { signedIn: true, ...NOTHING };
  const me = await getGatewayApplicantMe(session, gatewayPublicId).catch(
    () => null,
  );
  // Unreadable: the form shows as for anyone, and Submit still enforces
  // the one-application rule.
  if (me === null) return { signedIn: true, ...NOTHING };
  return {
    signedIn: true,
    needsCompany: me.needsCompany,
    prefill:
      me.prefill === null
        ? null
        : { ...me.prefill, contactEmail: user.email },
    materials: me.materials.map((document) => ({
      id: document.id,
      name: document.title,
      detail: `${TYPE_WORDS[document.documentType] ?? "Document"} · only if you tick it`,
    })),
    applied: me.applied,
  };
}
