import type { Metadata } from "next";

import { previewInvitation } from "@capital-q/api-client";
import { InvitationTokenSchema } from "@capital-q/contracts";

import { getSessionUser } from "@/auth/session";
import { apiSession } from "@/features/q/context";
import { JoinCard } from "@/features/team/join-card";
import { loadMyOrganisations } from "@/features/team/load-organisations";
import { QSection } from "@/features/q/q-section";
import { serverT } from "@/features/i18n/server";

export const metadata: Metadata = { title: "Join your team" };
export const dynamic = "force-dynamic";

/**
 * An invitation's link (G1/G2). Signed-out visitors are sent to sign in or
 * sign up first and come back here. The page reads what the link invites
 * to (the token goes to the API in a header) and offers Join; joining is
 * the API's to allow, as the invited, confirmed email only.
 */
export default async function JoinPage({
  params,
}: {
  readonly params: Promise<{ readonly token: string }>;
}) {
  const t = await serverT();
  const { token } = await params;
  const valid = InvitationTokenSchema.safeParse(token);
  const [session, user, organisations] = await Promise.all([
    apiSession(),
    getSessionUser(),
    loadMyOrganisations(),
  ]);
  // The API adds the invitation's id (for Decline) and expiry only when
  // it was sent to this signed-in person's verified email.
  const preview =
    !valid.success || session === null
      ? null
      : await previewInvitation(session, valid.data).catch(() => null);
  const current =
    organisations.find((organisation) => organisation.active) ?? null;
  return (
    <QSection
      id="invitation"
      kind="OTHER"
      total={0}
      label={t("an invitation to join")}
    >
      <JoinCard
        token={valid.success ? valid.data : ""}
        preview={preview}
        signedInAs={user?.email ?? null}
        invitation={
          preview?.invitationId === undefined || preview.expiresAt === undefined
            ? null
            : {
                invitationId: preview.invitationId,
                expiresAt: preview.expiresAt,
              }
        }
        keeps={current === null ? null : current.name}
        alreadyIn={
          preview !== null &&
          organisations.some(
            (organisation) => organisation.name === preview.organisationName,
          )
        }
      />
    </QSection>
  );
}
