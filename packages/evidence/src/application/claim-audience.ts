import { z } from "zod";

import {
  AuditActionTypeSchema,
  AuditResourceTypeSchema,
  auditActorFromContext,
  createAuditEventId,
  occurredNow,
} from "@capital-q/audit";
import { UuidSchema, type CorrelationId } from "@capital-q/contracts";
import { capability, type ActorContext } from "@capital-q/security";

import { ClaimIdSchema, type Claim } from "../contracts/index.js";
import {
  ClaimNotFoundError,
  ClaimRevisionConflictError,
  EvidenceRuleError,
} from "../domain/errors.js";
import { claimChangedEvent } from "../events/index.js";
import { EVIDENCE_RECORD, subjectScope } from "./authority.js";
import { visibleClaim } from "./claim-use-cases.js";
import type { EvidenceServiceDependencies } from "./dependencies.js";

/**
 * ADR 0083 (owner decision 116): who may read one of the company's own
 * figure claims, changed by the company and nothing else.
 *
 *   publish   founder_private (or another private scope) -> network_visible,
 *             or -> relationship_shared bound to one relationship
 *   withdraw  a published figure -> founder_private
 *
 * Each is one new revision, in one transaction with its audit and
 * claim.changed: the content is carried over unchanged, the revision
 * records the audience it set, and the earlier revisions stay as history.
 * Only a CURRENT company-stated figure (USER_CLAIM on a financial or
 * traction key) is published. The relationship's own company is checked
 * by the database (it must be the claim's subject); the caller checks it
 * is the company's relationship before asking. Authority: the subject's
 * owner organisation, holding evidence.record and disclosure.manage on it.
 */

const RESOURCE_CLAIM = AuditResourceTypeSchema.parse("claim");
const PUBLISHED = AuditActionTypeSchema.parse("claim.published");
const WITHDRAWN = AuditActionTypeSchema.parse("claim.publication_withdrawn");
const DISCLOSURE_MANAGE = capability("disclosure.manage");

/** A company figure's key: "financial.revenue", "traction.customer_count". */
export const COMPANY_FIGURE_CLAIM_KEY =
  /^(?:traction|financial)\.[a-z][a-z0-9_]{0,62}$/u;

const PRIVATE_SCOPES: ReadonlySet<string> = new Set([
  "personal_private",
  "organisation_private",
  "founder_private",
  "investor_private",
]);

export const ClaimAudienceSchema = z.discriminatedUnion("scope", [
  z.object({ scope: z.literal("network_visible") }).strict(),
  z
    .object({
      scope: z.literal("relationship_shared"),
      relationshipId: UuidSchema,
    })
    .strict(),
  z.object({ scope: z.literal("founder_private") }).strict(),
]);
export type ClaimAudience = z.infer<typeof ClaimAudienceSchema>;

export const ReviseClaimAudienceInputSchema = z
  .object({
    claimId: ClaimIdSchema,
    expectedRevisionNumber: z.number().int().min(1),
    audience: ClaimAudienceSchema,
    changeReason: z.string().trim().min(1).max(500),
  })
  .strict();
export type ReviseClaimAudienceInput = z.input<
  typeof ReviseClaimAudienceInputSchema
>;

export type ReviseClaimAudienceCommand = {
  readonly actor: ActorContext;
  readonly input: ReviseClaimAudienceInput;
  readonly correlationId: CorrelationId;
  /** The screen's or the approved card's key, kept with the audit record. */
  readonly idempotencyKey?: string | undefined;
};

/** Whether a claim may be published at all (before any audience rule). */
export function publishableFigure(claim: Claim): boolean {
  return (
    COMPANY_FIGURE_CLAIM_KEY.test(claim.claimKey) &&
    claim.subjectType === "COMPANY" &&
    claim.lifecycleStatus === "CURRENT" &&
    claim.truthClass === "USER_CLAIM" &&
    (claim.companyPublished === true ||
      PRIVATE_SCOPES.has(claim.visibilityScope))
  );
}

export function createReviseClaimAudience(
  dependencies: EvidenceServiceDependencies,
) {
  const { transactions, audit, outbox, repositories } = dependencies;
  return async (command: ReviseClaimAudienceCommand): Promise<Claim> => {
    const input = ReviseClaimAudienceInputSchema.parse(command.input);
    const { actor } = command;
    const { claim: visible, subject } = await visibleClaim(
      dependencies,
      actor,
      input.claimId,
    );
    for (const required of [EVIDENCE_RECORD, DISCLOSURE_MANAGE]) {
      await dependencies.authorization.requireCapability({
        actor,
        capability: required,
        resource: subjectScope(actor, subject),
      });
    }
    return transactions.run(async (tx) => {
      const claim = await repositories.claims.lockById(
        tx,
        actor.tenantId,
        visible.id,
      );
      if (claim === null) throw new ClaimNotFoundError();
      if (claim.currentRevisionNumber !== input.expectedRevisionNumber) {
        throw new ClaimRevisionConflictError();
      }
      const { audience } = input;
      const publish = audience.scope !== "founder_private";
      if (publish && !publishableFigure(claim)) {
        throw new EvidenceRuleError(
          "only a current, company-stated figure is published",
        );
      }
      if (!publish && claim.companyPublished !== true) {
        throw new EvidenceRuleError("only a published figure is withdrawn");
      }
      const revised = await repositories.claims.reviseAudience(tx, {
        tenantId: actor.tenantId,
        claimId: claim.id,
        expectedRevisionNumber: claim.currentRevisionNumber,
        visibilityScope: audience.scope,
        sharedRelationshipId:
          audience.scope === "relationship_shared"
            ? audience.relationshipId
            : null,
        companyPublished: publish,
        changeReason: input.changeReason,
        changedByType: actor.actorType === "HUMAN" ? "USER" : "SYSTEM",
        changedById: actor.userId,
      });
      if (revised === null) throw new ClaimRevisionConflictError();
      await audit.record(tx, {
        ...auditActorFromContext(actor),
        auditEventId: createAuditEventId(),
        actionType: publish ? PUBLISHED : WITHDRAWN,
        resourceType: RESOURCE_CLAIM,
        resourceId: revised.id,
        occurredAt: occurredNow(),
        outcome: "SUCCEEDED",
        metadata: {
          subjectType: revised.subjectType,
          subjectId: revised.subjectId,
          claimKey: revised.claimKey,
          revisionNumber: revised.currentRevisionNumber,
          from: claim.visibilityScope,
          to: audience.scope,
          ...(audience.scope === "relationship_shared"
            ? { relationshipId: audience.relationshipId }
            : {}),
          ...(command.idempotencyKey === undefined
            ? {}
            : { idempotencyKey: command.idempotencyKey.slice(0, 200) }),
        },
        correlationId: command.correlationId,
      });
      await outbox.enqueue(
        tx,
        claimChangedEvent(
          {
            actor,
            organisationId: subject.ownerOrganisationId,
            correlationId: command.correlationId,
          },
          {
            claimId: revised.id,
            subjectType: revised.subjectType,
            subjectId: revised.subjectId,
            changeKind: "REVISED",
            revisionNumber: revised.currentRevisionNumber,
          },
        ),
      );
      return revised;
    });
  };
}
