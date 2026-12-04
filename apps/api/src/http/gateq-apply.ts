import type { FastifyInstance, FastifyRequest } from "fastify";

import {
  ApplicationContactConfirmRequestSchema,
  ApplicationContactConfirmResponseSchema,
  ApplicationContactRequestSchema,
  ApplicationContactResponseSchema,
  ApplicationCoverageDtoSchema,
  ApplicationTranscriptDtoSchema,
  GATEQ_APPLY_CONTACT_CONFIRM_PATH,
  GATEQ_APPLY_CONTACT_PATH,
  GATEQ_APPLY_COVERAGE_PATH,
  GATEQ_APPLY_INTERVIEW_OPEN_PATH,
  GATEQ_APPLY_TRANSCRIPT_PATH,
  ApplicationAnswersRequestSchema,
  ApplicationAnswersResponseSchema,
  GATEQ_APPLY_ANSWERS_PATH,
  ApplicationSummaryDtoSchema,
  ApplicationTurnRequestSchema,
  ApplicationTurnResponseSchema,
  GATEQ_APPLY_SESSION_PATH,
  GATEQ_APPLY_START_PATH,
  GATEQ_APPLY_SUBMIT_PATH,
  GATEQ_APPLY_TURN_PATH,
  GATEQ_APPLY_VISITOR_HEADER,
  parseContract,
  StartApplicationRequestSchema,
  StartApplicationResponseSchema,
  SubmitApplicationRequestSchema,
  SubmitApplicationResponseSchema,
} from "@capital-q/contracts";
import {
  APPLICANT_TEXT_LINEAGE,
  factsFromAnswers,
  IntakeRefusedError,
  type ApplicantTurnResult,
  type ConversationService,
  type GateQGuestOperation,
  type GuestThrottle,
  type IntakeService,
} from "@capital-q/gateq-intake";
import { createHash, randomUUID } from "node:crypto";

import { clientAddressOf, isPrivateAddress } from "./general-rate-limit.js";

/**
 * `/v1/gateq/apply` — the public applicant surface (CQ-GATE-002R §2–§5).
 *
 * Every route here is anonymous. There is no `onRequest` context hook
 * anywhere below, deliberately and visibly: a GateQ applicant has no
 * Capital Q account, and the whole point of the packet is that they never
 * need one. Authority is a bearer credential that names exactly one
 * application at exactly one gateway and carries no capability at all.
 *
 * Three things the routes do rather than trust.
 *
 * **Nothing about identity comes from the body.** There is no tenant, no
 * investor organisation, no gateway version, no company id and no
 * qualification outcome in any request schema. The server derives all of
 * them from the credential and the frozen policy, because a field a
 * browser fills is a field a browser can forge.
 *
 * **Every refusal is the same refusal.** A forged credential, an expired
 * one, a revoked one and a valid one naming somebody else's application
 * are one 404. So are an unknown gateway, an unpublished one and a
 * malformed id. An endpoint that distinguishes them is an endpoint that
 * answers questions nobody asked.
 *
 * **What comes back is the deterministic answer.** The reply is the
 * model's; the applicant's standing is GATE-001's, recomputed after the
 * turn's facts were recorded. A model sentence saying "looks like you
 * qualify" changes nothing in the payload beside it.
 */

export type GateQApplyRoutesDependencies = {
  readonly intake: IntakeService;
  readonly conversation: ConversationService;
  /**
   * How much one credential may do (CQ-GATE-002S §8). Absent, the routes
   * serve unthrottled, which is what GATE-002R shipped and what this
   * closes; the composition root always supplies one.
   */
  readonly throttle?: GuestThrottle | undefined;
};

/**
 * The credential, from the Authorization header.
 *
 * A header rather than a cookie because an embedded gateway is a
 * third-party context, and a product that works only where third-party
 * cookies do is already broken in Safari.
 */
function credential(request: FastifyRequest): string {
  const header = request.headers.authorization;
  if (typeof header !== "string") return "";
  const [scheme, value] = header.split(" ");
  return scheme?.toLowerCase() === "bearer" ? (value ?? "") : "";
}

export function summaryDto(result: ApplicantTurnResult): unknown {
  return ApplicationSummaryDtoSchema.parse({
    reference: result.view.reference,
    status: result.view.status,
    declaredName: result.view.declaredName,
    // Their own words back, rendered for a person. The stored shape, the
    // dimension vocabulary and the internal ids stay on the server.
    facts: result.view.facts.map((fact) => ({
      dimension: fact.dimension,
      summary:
        fact.value.kind === "TEXT"
          ? fact.value.text
          : fact.value.kind === "CODE"
            ? fact.value.code
            : fact.value.kind === "AMOUNT"
              ? `${fact.value.amount} ${fact.value.currency}`
              : fact.value.kind === "PHRASES"
                ? fact.value.phrases.join(", ")
                : fact.value.declined === true
                  ? "preferred not to say"
                  : "not known yet",
      provenance: fact.provenance,
    })),
    documentCount: result.view.documentCount,
    submittedAt: result.view.submittedAt,
    access: result.access,
    // Labels the investor published, never the configuration behind them.
    unmet: result.unmet,
    stillNeeded: result.stillNeeded,
    ...(result.unresolved === undefined || result.unresolved.length === 0
      ? {}
      : { unresolved: [...result.unresolved] }),
    ...(result.askCurrency === undefined
      ? {}
      : { askCurrency: result.askCurrency }),
  });
}

/**
 * Who a new application is counted against (formerly the web process's own
 * map, mobile logic 2026-12-04). A direct caller (a mobile app, a browser)
 * is its own client address. Capital Q's web server starts for anonymous
 * visitors from the private network and names the visitor in
 * GATEQ_APPLY_VISITOR_HEADER; that header is read only from a private
 * address, so an internet caller cannot pick its own bucket. Null: no
 * visitor is known (an internal caller that named none), and only the
 * gateway's ceiling applies, as before. The key is a digest: the address is
 * never stored, logged or sent on.
 */
export function visitorKeyOf(request: FastifyRequest): string | null {
  const address = clientAddressOf(request);
  let visitor: string = address;
  if (isPrivateAddress(address)) {
    const named = request.headers[GATEQ_APPLY_VISITOR_HEADER];
    const value = typeof named === "string" ? named.trim() : "";
    if (value === "" || value.length > 64 || /\s/u.test(value)) return null;
    visitor = value;
  }
  return `visitor:${createHash("sha256").update(visitor).digest("hex")}`;
}

export function registerGateQApplyRoutes(
  app: FastifyInstance,
  dependencies: GateQApplyRoutesDependencies,
): void {
  const { intake, conversation, throttle } = dependencies;

  /** One answer for every way a guest request can be wrong. */
  const refuse = (
    error: unknown,
    reply: { callNotFound: () => void },
    toldApart: readonly IntakeRefusedError["refusal"][] = [],
  ): undefined => {
    // A spent allowance is the one refusal that is not a 404. Telling an
    // honest founder their application had vanished, when it is simply
    // their turn budget that ran out, would be a lie that costs them the
    // application. It goes to the central problem handler, which owns the
    // public wording.
    // Slice 1: an unconfirmed contact is the other one. The founder can
    // fix it on the same screen, so it is a 409 the problem handler words,
    // never a 404 that says the application is gone. Live D8: Q still
    // answering their last message is a 409 that says so.
    if (
      error instanceof IntakeRefusedError &&
      error.refusal !== "TOO_MANY_REQUESTS" &&
      error.refusal !== "REPLY_IN_PROGRESS" &&
      error.refusal !== "CONTACT_NOT_CONFIRMED" &&
      !toldApart.includes(error.refusal)
    ) {
      reply.callNotFound();
      return undefined;
    }
    throw error;
  };

  /**
   * Verify the credential, then charge this operation to the session it
   * names.
   *
   * The order is the security property, and getting it backwards was a
   * real defect here: charging first meant a forged token could fill the
   * bucket table and learn a 429, which tells an attacker the endpoint
   * counted them. A credential earns a quota by being real. An
   * unverifiable one is refused exactly as it always was, costs nothing,
   * and leaves no trace to probe.
   *
   * Keyed on the session id, which is server-issued and not derived from
   * the secret at all, so nothing replayable as a session ever reaches a
   * counter, a log line or a metric label.
   *
   * Throwing TOO_MANY_REQUESTS rather than calling `callNotFound` is
   * deliberate: a 404 would tell an honest founder their application had
   * vanished when only their turn budget ran out. The problem handler
   * turns it into a plain 429 that names nobody.
   */
  const charge = async (
    credential: string,
    operation: GateQGuestOperation,
  ): Promise<void> => {
    if (throttle === undefined) return;
    // Throws IntakeRefusedError for anything forged, expired or revoked,
    // which the caller already turns into the same 404 as every other way
    // a guest request can be wrong.
    const guest = await intake.authorise(credential);
    if (!(await throttle.charge({ sessionId: guest.sessionId, operation }))) {
      throw new IntakeRefusedError("TOO_MANY_REQUESTS");
    }
  };

  app.post(GATEQ_APPLY_START_PATH, async (request, reply) => {
    const input = parseContract(
      StartApplicationRequestSchema,
      request.body,
      "No such gateway.",
    );
    try {
      // Before any row or model call. First the visitor, so one visitor
      // cannot spend the gateway's ceiling for everyone; then the gateway,
      // because a stranger has no session yet.
      const visitor = visitorKeyOf(request);
      if (
        throttle !== undefined &&
        visitor !== null &&
        !(await throttle.charge({
          sessionId: visitor,
          operation: "VISITOR_START",
        }))
      ) {
        throw new IntakeRefusedError("TOO_MANY_REQUESTS");
      }
      if (
        throttle !== undefined &&
        !(await throttle.charge({
          sessionId: `start:${input.gatewayPublicId}`,
          operation: "START",
        }))
      ) {
        throw new IntakeRefusedError("TOO_MANY_REQUESTS");
      }
      const started = await intake.start({
        gatewayPublicId: input.gatewayPublicId,
      });
      // F1: the form needs no opening line, so it reaches no model.
      const opening =
        input.mode === "form"
          ? ""
          : await conversation.openingFor({
              token: started.token,
              correlationId: randomUUID(),
            });
      const summary = await conversation.summary(started.token);
      void reply.code(201).header("Cache-Control", "no-store");
      return StartApplicationResponseSchema.parse({
        // Shown once. The server kept only its verifier, so this is the
        // only moment it exists anywhere but the applicant's browser.
        sessionToken: started.token,
        expiresAt: started.expiresAt,
        application: summaryDto(summary),
        reply: opening,
      });
    } catch (error: unknown) {
      return refuse(error, reply);
    }
  });

  app.get(GATEQ_APPLY_SESSION_PATH, async (request, reply) => {
    try {
      const token = credential(request);
      await charge(token, "RESUME");
      const summary = await conversation.summary(token);
      void reply.header("Cache-Control", "no-store");
      return summaryDto(summary);
    } catch (error: unknown) {
      return refuse(error, reply);
    }
  });

  app.post(GATEQ_APPLY_TURN_PATH, async (request, reply) => {
    const input = parseContract(
      ApplicationTurnRequestSchema,
      request.body,
      "The message is not valid.",
    );
    const token = credential(request);
    try {
      // Before the model call, not after it: a refused turn must cost
      // nothing but the request that made it.
      await charge(token, "TURN");
      const outcome = await conversation.turn({
        token,
        message: input.message,
        clientTurnId: input.clientTurnId,
        ...(input.channel === undefined ? {} : { channel: input.channel }),
        correlationId: randomUUID(),
      });
      void reply.header("Cache-Control", "no-store");
      return ApplicationTurnResponseSchema.parse({
        reply: outcome.reply,
        deduplicated: outcome.deduplicated,
        application: summaryDto(outcome),
      });
    } catch (error: unknown) {
      return refuse(error, reply);
    }
  });

  /**
   * F1: the GateQ form's answers. Recorded as applicant-provided facts, then
   * the deterministic answer comes back, exactly as after a turn -- but no
   * model is reached. A founder's "I'd rather not say" arrives as DECLINED
   * and is recorded as asked-and-unknown, never as a no.
   */
  app.post(GATEQ_APPLY_ANSWERS_PATH, async (request, reply) => {
    const input = parseContract(
      ApplicationAnswersRequestSchema,
      request.body,
      "The answers are not valid.",
    );
    const token = credential(request);
    try {
      await charge(token, "ANSWERS");
      // The applicant's own typed form answers: provably text-only.
      await intake.recordFacts({
        token,
        facts: factsFromAnswers(input),
        disclosureLineage: APPLICANT_TEXT_LINEAGE,
        // Slice 3: recorded as FORM statements too, labelled as the form.
        origin: "FORM",
      });
      const summary = await conversation.summary(token);
      void reply.header("Cache-Control", "no-store");
      return ApplicationAnswersResponseSchema.parse({
        application: summaryDto(summary),
      });
    } catch (error: unknown) {
      return refuse(error, reply);
    }
  });

  app.post(GATEQ_APPLY_SUBMIT_PATH, async (request, reply) => {
    const input = parseContract(
      SubmitApplicationRequestSchema,
      request.body,
      "The request is not valid.",
    );
    const token = credential(request);
    try {
      await charge(token, "SUBMIT");
      const submitted = await intake.submit({
        token,
        clientRequestId: input.clientRequestId,
      });
      const summary = await conversation.summary(token);
      void reply.header("Cache-Control", "no-store");
      return SubmitApplicationResponseSchema.parse({
        submittedAt: submitted.submittedAt,
        deduplicated: submitted.deduplicated,
        application: summaryDto(summary),
      });
    } catch (error: unknown) {
      // Live 2026-10-15: a real application with a required answer still
      // unknown (stage) was told it had vanished. Only a verified
      // credential reaches this refusal, so saying "not ready" tells the
      // applicant nothing they cannot read on their own coverage screen.
      return refuse(error, reply, ["NOT_READY_TO_SUBMIT", "ALREADY_APPLIED"]);
    }
  });

  // -------------------------------------------------------------------------
  // GateQ slice 1: contact first, the transcript and the coverage check.
  // All guest-credential scoped, all charged to the verified session.
  // -------------------------------------------------------------------------

  app.post(GATEQ_APPLY_CONTACT_PATH, async (request, reply) => {
    const input = parseContract(
      ApplicationContactRequestSchema,
      request.body,
      "The contact details are not valid.",
    );
    const token = credential(request);
    try {
      // Before the email: a refused request sends nothing.
      await charge(token, "CONTACT");
      const saved = await intake.startContact({ token, contact: input });
      void reply.header("Cache-Control", "no-store");
      return ApplicationContactResponseSchema.parse(saved);
    } catch (error: unknown) {
      return refuse(error, reply);
    }
  });

  app.post(GATEQ_APPLY_CONTACT_CONFIRM_PATH, async (request, reply) => {
    const input = parseContract(
      ApplicationContactConfirmRequestSchema,
      request.body,
      "The code is not valid.",
    );
    const token = credential(request);
    try {
      await charge(token, "CONTACT_CONFIRM");
      const confirmed = await intake.confirmContact({
        token,
        code: input.code,
      });
      void reply.header("Cache-Control", "no-store");
      return ApplicationContactConfirmResponseSchema.parse(confirmed);
    } catch (error: unknown) {
      return refuse(error, reply);
    }
  });

  app.get(GATEQ_APPLY_TRANSCRIPT_PATH, async (request, reply) => {
    const token = credential(request);
    try {
      await charge(token, "TRANSCRIPT");
      const turns = await conversation.transcript(token);
      void reply.header("Cache-Control", "no-store");
      return ApplicationTranscriptDtoSchema.parse({ turns });
    } catch (error: unknown) {
      return refuse(error, reply);
    }
  });

  app.post(GATEQ_APPLY_INTERVIEW_OPEN_PATH, async (request, reply) => {
    const token = credential(request);
    try {
      const existing = await conversation.transcript(token);
      if (existing.length > 0) {
        await charge(token, "TRANSCRIPT");
        void reply.header("Cache-Control", "no-store");
        return ApplicationTranscriptDtoSchema.parse({ turns: existing });
      }
      // A form-started application has no opening line yet: Q asks the
      // first question here, so the founder answers rather than starts.
      // Stored once under its fixed turn id; a concurrent open is a no-op.
      await charge(token, "TURN");
      await conversation.openingFor({ token, correlationId: randomUUID() });
      const turns = await conversation.transcript(token);
      void reply.header("Cache-Control", "no-store");
      return ApplicationTranscriptDtoSchema.parse({ turns });
    } catch (error: unknown) {
      return refuse(error, reply);
    }
  });

  app.get(GATEQ_APPLY_COVERAGE_PATH, async (request, reply) => {
    const token = credential(request);
    try {
      await charge(token, "COVERAGE");
      const coverage = await intake.coverage(token);
      void reply.header("Cache-Control", "no-store");
      return ApplicationCoverageDtoSchema.parse(coverage);
    } catch (error: unknown) {
      return refuse(error, reply);
    }
  });
}
